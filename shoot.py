"""Take the 4 Scrapyard Tumble screenshots with Camoufox (headless Firefox).

Serves game/ locally, opens each ?shot= scene at 1280x720, waits for
window.__shotReady, saves a JPEG under screenshots/. Prints each shot's
score/won state from the page so a bad scene is visible immediately.
Usage: python3 shoot.py  (run from the push2 directory)
"""
import json
import os
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.abspath(__file__))
VENV_PY = "/home/hatch/workspace/camoufox-scratch/.venv/bin/python"
PORT = 8931


def main():
    with open(os.path.join(ROOT, "shots.json")) as f:
        shots = json.load(f)
    server = subprocess.Popen(
        ["node", "serve.ts", "--port", str(PORT)],
        cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        time.sleep(1.5)
        driver = os.path.join(ROOT, "shoot-driver.py")
        with open(driver, "w") as f:
            f.write(DRIVER)
        result = subprocess.run(
            [VENV_PY, driver, str(PORT), json.dumps(shots), ROOT],
            capture_output=True, text=True, timeout=300,
        )
        print(result.stdout)
        print(result.stderr, file=sys.stderr)
        return result.returncode
    finally:
        server.terminate()


DRIVER = '''
import json
import sys
from camoufox.sync_api import Camoufox

port, shots_json, root = sys.argv[1], sys.argv[2], sys.argv[3]
shots = json.loads(shots_json)
with Camoufox(headless=True) as browser:
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    for shot in shots:
        url = f"http://127.0.0.1:{port}/index.html{shot['query']}"
        page.goto(url, timeout=60000)
        try:
            page.wait_for_function(
                "document.documentElement.getAttribute('data-shot-ready') === 'true'",
                timeout=30000)
        except Exception as e:
            print(shot["name"], "NOT READY:", e)
            continue
        state = page.evaluate(
            "() => ({score: document.getElementById('status')?.textContent || ''})")
        path = f"{root}/screenshots/{shot['name']}"
        page.screenshot(path=path, type="jpeg", quality=88)
        size = __import__("os").path.getsize(path)
        print(shot["name"], size, "bytes", "| status:", state["score"])
    print("PAGE ERRORS:", errors if errors else "none")
'''

if __name__ == "__main__":
    sys.exit(main())
