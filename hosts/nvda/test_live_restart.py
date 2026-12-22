"""Run the actual Node speech service twice with a simulated NVDA player."""
from pathlib import Path
from unittest.mock import patch

from test_driver import driver_module


def main():
    settings = {"node": "node", "repo": str(Path(__file__).resolve().parents[2]), "frontend": "qlatt-english"}
    with patch.object(driver_module, "load_settings", return_value=settings), \
            patch.object(driver_module.nvwave, "WavePlayer", create=True):
        driver = driver_module.SynthDriver()

    def speak(text):
        driver.speak([text])
        driver._thread.join(timeout=60)
        assert not driver._thread.is_alive()

    try:
        speak("First.")
        first = driver._server.process
        first.kill()
        first.wait(timeout=5)
        speak("Second.")
        assert driver._server.process.pid != first.pid
        feeds = [call.args[0] for call in driver._player.feed.call_args_list]
        assert len(feeds) == 2 and all(any(data) for data in feeds)
        print("Non-silent PCM bytes before and after Node exit", [len(data) for data in feeds])
    finally:
        driver.terminate()


if __name__ == "__main__":
    main()
