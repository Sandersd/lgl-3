"""Check the built studio in isolated Chromium profiles without sending an inquiry."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from uuid import uuid4
from threading import Thread
from urllib.parse import urlsplit
import json
import os
import time

from playwright.sync_api import sync_playwright, expect

BASE = Path(__file__).resolve().parents[2]
OUT = BASE / "artifacts" / "browser" / (os.environ.get("STUDIO_RUN_ID") or uuid4().hex)


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(context, root, label):
    failures = []

    def local_only(route):
        url = route.request.url
        if url.startswith(root) or urlsplit(url).scheme in ("data", "blob"):
            route.continue_()
        else:
            failures.append("Nonlocal request to " + str(urlsplit(url).hostname))
            route.abort()

    context.route("**/*", local_only)
    page = context.new_page()
    page.set_default_timeout(12000)
    page.on("pageerror", lambda error: failures.append(str(error)))
    page.on("console", lambda msg: failures.append(msg.text) if msg.type == "error" else None)
    page.on("response", lambda r: failures.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    locate = page.locator
    started = time.monotonic()
    try:
        page.goto(root)
        expect(locate("#experiments .toy")).to_have_count(6)
        expect(locate(".portrait.ready, .portrait.flat")).to_have_count(1)
        elapsed = round(1000 * (time.monotonic() - started))
        if page.evaluate("document.documentElement.scrollWidth > innerWidth + 1"):
            raise RuntimeError("Horizontal overflow")
        if label == "mobile":
            locate("#menu").tap()
            expect(locate("#menu")).to_have_attribute("aria-expanded", "true")
            page.keyboard.press("Escape")
            expect(locate("#menu")).to_be_focused()
        if label == "fallback":
            expect(locate(".portrait.flat")).to_have_count(1)
            expect(locate("#bloom")).to_have_attribute("aria-hidden", "true")
        else:
            expect(locate(".portrait.ready")).to_have_count(1)
            locate(".finishes button").nth(1).click()
            expect(locate(".hero")).to_have_attribute("data-shape", "1")
            locate("#bloom").press("Space")
        page.screenshot(path=OUT / f"{label}-start.png")
        locate('a.client[href="#work/predicate"]').click()
        expect(locate("#caseName")).to_have_text("Predicate")
        locate("#detail [data-close]").click()
        expect(locate("#detail")).to_be_hidden()

        if label != "fallback":
            tile = locate('#experiments a[href="#play/copy-derby"]')
            tile.tap() if label == "mobile" else tile.click()
            expect(locate("#playing")).to_have_text("Copy Derby")
            expect(locate('#screen iframe.live[title="Copy Derby"]')).to_have_count(1)
            frame = page.frame_locator("#screen iframe")
            expect(frame.locator("#proof")).to_have_attribute("aria-label", "4 legs, 1 head", timeout=15000)
            permissions = locate("#screen iframe").get_attribute("allow")
            if not all(k in permissions for k in ("camera 'none'", "microphone 'none'")):
                raise RuntimeError("Unexpected media permission")
            locate("#next").click()
            expect(locate("#playing")).to_have_text("Grainfield")
            expect(locate('#screen iframe.live[title="Grainfield"]')).to_have_count(1)
            expect(frame.locator("canvas#stage.ready")).to_be_visible(timeout=25000)
            locate("#like").click()
            expect(locate("#screen iframe")).to_have_count(0)
            expect(locate("#reference")).to_be_visible()
            expect(locate("#reference")).to_contain_text("Grainfield")
            expect(locate('#inquiry input[value="3D experience"]')).to_be_checked()
            page.screenshot(path=OUT / f"{label}-inquiry.png")
            locate("#reference button").click()
            expect(locate("#reference")).to_be_hidden()
            locate("#brief [data-close]").click()
            expect(locate("#brief")).to_be_hidden()
            expect(tile).to_be_focused()
        if failures:
            raise RuntimeError(str(failures))
        return {"profile": label, "ready_ms": elapsed}
    except Exception:
        page.screenshot(path=OUT / f"{label}-failure.png", timeout=5000)
        raise
    finally:
        context.close()


def main():
    OUT.mkdir(exist_ok=True, parents=True)
    results = []
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(BASE / "dist"))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            root = f"http://127.0.0.1:{server.server_port}/"
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.environ.get("STUDIO_CHROME"),
                                            args=["--enable-unsafe-swiftshader"])
                for label, w, h in [("desktop", 1440, 900), ("mobile", 390, 844), ("fallback", 360, 740)]:
                    context = browser.new_context(viewport={"width": w, "height": h},
                                                  has_touch=label != "desktop", is_mobile=label != "desktop",
                                                  service_workers="block", permissions=[])
                    if label == "fallback":
                        context.add_init_script("""const get = HTMLCanvasElement.prototype.getContext
                          HTMLCanvasElement.prototype.getContext = function(type,...args) {
                            return type === 'webgl2' ? null : get.call(this,type,...args)
                          }""")
                    results.append(check(context, root, label))
                browser.close()
        finally:
            server.shutdown()
    (OUT / "timings.json").write_text(json.dumps(results, indent=2) + "\n")
    print(results)


if __name__ == "__main__":
    main()
