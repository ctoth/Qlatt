//! Numeric builtins of the semantics evaluator.
//!
//! Reference: `registerNumericBuiltins` (src/semantics/register-builtins.ts)
//! over src/builtin-functions.ts; normative text: docs/host-contract.md
//! section 4 and investigations/cel-prototype-rust/builtins.md.
//!
//! - `dbToLinear`: Klatt (1980) PARCOE.FOR GETAMP, 6 dB per doubling between
//!   the document's `dbFloorDb` and `dbCeilingDb`.
//! - `dbToLinearKlsyn`: klsyn88 `parwvt.h`, `DBtoLIN(dB) = amptable[dB] * 0.001`.
//! - `proximity`: Klatt (1980) PARCOE.FOR NDBCOR correction table.
//! - `resonatorMagnitudeDb`: two-pole resonator magnitude for parallel formant
//!   amplitude correction (Lin 1995; Klatt 1980 resonator).
//! - `mod`: floored modulo (Knuth, The Art of Computer Programming vol. 1,
//!   section 1.2.4); `round`: halves away from zero (C99 `round`, Fortran NINT).
//!
//! The conversion domains are document data (host contract section 4): they
//! are read from the owning document's constants, never from host defaults.
//!
//! Registration matches the reference's arities: functions written with rest
//! parameters are registered at one and two arguments (`registerFunction`
//! in src/semantics/cel-evaluator.ts), so a unary function ignores a second
//! argument; `floor`, `ceil`, `round` take one, `mod` two and
//! `resonatorMagnitudeDb` four. Every argument the reference validates must be
//! a finite number after CEL ints convert to binary64.

use crate::dialect::type_name;
use crate::document::LoadError;
use crate::error::{qlatt_error, ErrorKind};
use cel::extractors::Arguments;
use cel::{Context, ExecutionError, Value};
use serde_json::Value as Json;
use std::f64::consts::PI;
use std::sync::Arc;

/// The amplitude conversion domain carried by a semantics document.
#[derive(Clone, Debug, PartialEq)]
pub struct AmplitudeDomain {
    pub db_floor_db: f64,
    pub db_ceiling_db: f64,
    pub db_per_doubling: f64,
    pub ndb_cor: Vec<f64>,
    pub ndb_cor_bin_hz: f64,
    pub ndb_cor_min_hz: f64,
    pub ndb_cor_max_hz: f64,
    pub klsyn_amp_table: Vec<f64>,
    pub klsyn_amp_scale: f64,
}

const DOMAIN_KEYS: [&str; 9] = [
    "dbFloorDb",
    "dbCeilingDb",
    "dbPerDoubling",
    "ndbCor",
    "ndbCorBinHz",
    "ndbCorMinHz",
    "ndbCorMaxHz",
    "klsynAmpTable",
    "klsynAmpScale",
];

fn domain_error(path: &str, message: impl Into<String>) -> LoadError {
    LoadError {
        code: "E_SEMANTICS_AMPLITUDE_DOMAIN",
        path: path.to_string(),
        message: message.into(),
        source: None,
    }
}

impl AmplitudeDomain {
    /// `None` when the document carries none of the domain constants; an error
    /// when it carries some but not all, or an inconsistent table.
    pub fn from_constants(
        constants: &serde_json::Map<String, Json>,
    ) -> Result<Option<Self>, LoadError> {
        let present: Vec<&str> = DOMAIN_KEYS
            .iter()
            .copied()
            .filter(|key| constants.contains_key(*key))
            .collect();
        if present.is_empty() {
            return Ok(None);
        }
        if present.len() != DOMAIN_KEYS.len() {
            let missing: Vec<&str> = DOMAIN_KEYS
                .iter()
                .copied()
                .filter(|key| !constants.contains_key(*key))
                .collect();
            return Err(domain_error(
                "/constants",
                format!(
                    "amplitude domain is incomplete; missing {}",
                    missing.join(", ")
                ),
            ));
        }
        let scalar = |key: &str| -> Result<f64, LoadError> {
            constants[key]
                .as_f64()
                .filter(|x| x.is_finite())
                .ok_or_else(|| {
                    domain_error(&format!("/constants/{key}"), "must be a finite number")
                })
        };
        let table = |key: &str| -> Result<Vec<f64>, LoadError> {
            let invalid = || {
                domain_error(
                    &format!("/constants/{key}"),
                    "must be a nonempty list of finite numbers",
                )
            };
            let items = constants[key]
                .as_array()
                .filter(|items| !items.is_empty())
                .ok_or_else(invalid)?;
            items
                .iter()
                .map(|item| item.as_f64().filter(|x| x.is_finite()).ok_or_else(invalid))
                .collect()
        };
        let domain = AmplitudeDomain {
            db_floor_db: scalar("dbFloorDb")?,
            db_ceiling_db: scalar("dbCeilingDb")?,
            db_per_doubling: scalar("dbPerDoubling")?,
            ndb_cor: table("ndbCor")?,
            ndb_cor_bin_hz: scalar("ndbCorBinHz")?,
            ndb_cor_min_hz: scalar("ndbCorMinHz")?,
            ndb_cor_max_hz: scalar("ndbCorMaxHz")?,
            klsyn_amp_table: table("klsynAmpTable")?,
            klsyn_amp_scale: scalar("klsynAmpScale")?,
        };
        // Host contract section 4: reject unless the table covers the domain in
        // whole bins.
        let bins = (domain.ndb_cor_max_hz - domain.ndb_cor_min_hz) / domain.ndb_cor_bin_hz;
        if !(bins.is_finite() && bins.fract() == 0.0 && bins == domain.ndb_cor.len() as f64) {
            return Err(domain_error(
                "/constants/ndbCor",
                format!(
                    "ndbCor has {} entries; (ndbCorMaxHz - ndbCorMinHz) / ndbCorBinHz is {bins}",
                    domain.ndb_cor.len()
                ),
            ));
        }
        Ok(Some(domain))
    }

    pub fn db_to_linear(&self, db: f64) -> f64 {
        if !db.is_finite() || db <= self.db_floor_db {
            return 0.0;
        }
        2f64.powf(js_min(&[self.db_ceiling_db, db]) / self.db_per_doubling)
    }

    pub fn db_to_linear_klsyn(&self, db: f64) -> f64 {
        if !db.is_finite() || db < 0.0 {
            return 0.0;
        }
        let last = (self.klsyn_amp_table.len() - 1) as f64;
        let index = db.floor().min(last).max(0.0) as usize;
        self.klsyn_amp_table[index] * self.klsyn_amp_scale
    }

    pub fn proximity(&self, delta: f64) -> f64 {
        if !delta.is_finite() || delta < self.ndb_cor_min_hz || delta >= self.ndb_cor_max_hz {
            return 0.0;
        }
        let index = ((delta - self.ndb_cor_min_hz) / self.ndb_cor_bin_hz).floor();
        let last = (self.ndb_cor.len() - 1) as f64;
        self.ndb_cor[index.min(last).max(0.0) as usize]
    }
}

/// `Math.min` over finite arguments: `-0` is less than `+0`.
fn js_min(values: &[f64]) -> f64 {
    values.iter().fold(f64::INFINITY, |acc, &v| {
        if v < acc || (v == 0.0 && acc == 0.0 && v.is_sign_negative()) {
            v
        } else {
            acc
        }
    })
}

/// `Math.max` over finite arguments: `+0` is greater than `-0`.
fn js_max(values: &[f64]) -> f64 {
    values.iter().fold(f64::NEG_INFINITY, |acc, &v| {
        if v > acc || (v == 0.0 && acc == 0.0 && acc.is_sign_negative()) {
            v
        } else {
            acc
        }
    })
}

/// Two-pole resonator magnitude in dB, in the reference's operation order.
pub fn resonator_magnitude_db(
    eval_freq: f64,
    pole_freq: f64,
    pole_bw: f64,
    sample_rate: f64,
) -> f64 {
    let theta = (2.0 * PI * pole_freq) / sample_rate;
    let r = ((-PI * pole_bw) / sample_rate).exp();
    let w = (2.0 * PI * eval_freq) / sample_rate;
    let (cos_w, sin_w) = (w.cos(), w.sin());
    let (cos_theta, sin_theta) = (theta.cos(), theta.sin());
    let dx1 = cos_w - r * cos_theta;
    let dy1 = sin_w - r * sin_theta;
    let d1sq = dx1 * dx1 + dy1 * dy1;
    let dx2 = cos_w - r * cos_theta;
    let dy2 = sin_w + r * sin_theta;
    let d2sq = dx2 * dx2 + dy2 * dy2;
    let mag_sq = 1.0 / (d1sq * d2sq);
    10.0 * mag_sq.log10()
}

/// `round(x)`: `Math.sign(x) * Math.round(Math.abs(x))`, zero normalized.
pub fn round(x: f64) -> f64 {
    // For |x| >= 0, Math.round (ties toward +infinity) equals f64::round
    // (ties away from zero); the sign is then restored.
    let rounded = x.abs().round().copysign(x);
    if rounded == 0.0 {
        0.0
    } else {
        rounded
    }
}

/// `mod(a, b)`: floored modulo; `None` for a zero divisor.
pub fn floored_mod(a: f64, b: f64) -> Option<f64> {
    if b == 0.0 {
        return None;
    }
    let remainder = a % b;
    Some(if remainder == 0.0 {
        0.0
    } else if remainder.is_sign_negative() == b.is_sign_negative() {
        remainder
    } else {
        remainder + b
    })
}

/// `requireNumericArg`: a finite number after converting a CEL int.
fn numeric(function: &str, index: usize, args: &[Value]) -> Result<f64, ExecutionError> {
    let value = match args.get(index) {
        Some(Value::Float(x)) => Some(*x),
        Some(Value::Int(i)) => Some(*i as f64),
        _ => None,
    };
    value.filter(|x| x.is_finite()).ok_or_else(|| {
        qlatt_error(
            ErrorKind::Builtin,
            format!("{function} expected finite numeric argument at index {index}"),
        )
    })
}

fn check_arity(function: &str, arities: &[usize], args: &[Value]) -> Result<(), ExecutionError> {
    if arities.contains(&args.len()) {
        return Ok(());
    }
    let types: Vec<&str> = args.iter().map(type_name).collect();
    Err(qlatt_error(
        ErrorKind::NoMatchingOverload,
        format!(
            "found no matching overload for '{function}({})'",
            types.join(", ")
        ),
    ))
}

fn require_domain<'a>(
    function: &str,
    domain: &'a Option<Arc<AmplitudeDomain>>,
) -> Result<&'a AmplitudeDomain, ExecutionError> {
    domain.as_deref().ok_or_else(|| {
        qlatt_error(
            ErrorKind::Builtin,
            format!(
                "E_SEMANTICS_CONSTANT_REQUIRED: {function} requires the document amplitude domain ({})",
                DOMAIN_KEYS.join(", ")
            ),
        )
    })
}

/// A unary builtin over the validated argument and the document domain.
type UnaryBuiltin = fn(f64, &Option<Arc<AmplitudeDomain>>, &str) -> Result<f64, ExecutionError>;

/// Rest-parameter functions: registered at arities 1 and 2.
const VARIADIC: &[usize] = &[1, 2];

pub(crate) fn register(context: &mut Context<'static>, domain: Option<Arc<AmplitudeDomain>>) {
    fn unary(
        context: &mut Context<'static>,
        name: &'static str,
        domain: Option<Arc<AmplitudeDomain>>,
        apply: UnaryBuiltin,
    ) {
        context.add_function(name, move |Arguments(args): Arguments| {
            check_arity(name, VARIADIC, &args)?;
            let x = numeric(name, 0, &args)?;
            apply(x, &domain, name).map(Value::Float)
        });
    }

    unary(context, "dbToLinear", domain.clone(), |x, domain, name| {
        Ok(require_domain(name, domain)?.db_to_linear(x))
    });
    unary(
        context,
        "dbToLinearKlsyn",
        domain.clone(),
        |x, domain, name| Ok(require_domain(name, domain)?.db_to_linear_klsyn(x)),
    );
    unary(context, "proximity", domain, |x, domain, name| {
        Ok(require_domain(name, domain)?.proximity(x))
    });
    unary(context, "sqrt", None, |x, _, _| Ok(x.sqrt()));
    unary(context, "exp", None, |x, _, _| Ok(x.exp()));
    unary(context, "abs", None, |x, _, _| Ok(x.abs()));
    unary(context, "log", None, |x, _, _| Ok(x.ln()));

    for (name, fold) in [("min", js_min as fn(&[f64]) -> f64), ("max", js_max)] {
        context.add_function(name, move |Arguments(args): Arguments| {
            check_arity(name, VARIADIC, &args)?;
            let values = (0..args.len())
                .map(|index| numeric(name, index, &args))
                .collect::<Result<Vec<f64>, _>>()?;
            Ok::<Value, ExecutionError>(Value::Float(fold(&values)))
        });
    }

    context.add_function("pow", |Arguments(args): Arguments| {
        check_arity("pow", VARIADIC, &args)?;
        let x = numeric("pow", 0, &args)?;
        let y = numeric("pow", 1, &args)?;
        Ok::<Value, ExecutionError>(Value::Float(x.powf(y)))
    });

    context.add_function("resonatorMagnitudeDb", |Arguments(args): Arguments| {
        let name = "resonatorMagnitudeDb";
        check_arity(name, &[4], &args)?;
        Ok::<Value, ExecutionError>(Value::Float(resonator_magnitude_db(
            numeric(name, 0, &args)?,
            numeric(name, 1, &args)?,
            numeric(name, 2, &args)?,
            numeric(name, 3, &args)?,
        )))
    });

    for (name, apply) in [
        ("floor", f64::floor as fn(f64) -> f64),
        ("ceil", f64::ceil),
        ("round", round),
    ] {
        context.add_function(name, move |Arguments(args): Arguments| {
            check_arity(name, &[1], &args)?;
            Ok::<Value, ExecutionError>(Value::Float(apply(numeric(name, 0, &args)?)))
        });
    }

    context.add_function("mod", |Arguments(args): Arguments| {
        check_arity("mod", &[2], &args)?;
        let a = numeric("mod", 0, &args)?;
        let b = numeric("mod", 1, &args)?;
        floored_mod(a, b)
            .map(Value::Float)
            .ok_or_else(|| qlatt_error(ErrorKind::Builtin, "mod(a, b): zero divisor"))
    });
}
