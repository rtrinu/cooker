"""Small, polite client for the Wikipedia, Wikidata and Commons APIs."""

import json
import re
import shutil
import ssl
import subprocess
import time
from html import unescape
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

WIKIPEDIA = "https://en.wikipedia.org/w/api.php"
WIKIDATA = "https://www.wikidata.org/w/api.php"
COMMONS = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = "CookerRecipeApp/1.0 (dish photo lookup; python-urllib)"
BATCH = 50
PAUSE = 1.5


def tags_out(text):
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", text or ""))).strip()


class Client:
    use_curl = False

    def _curl(self, address):
        done = subprocess.run(
            ["curl", "-sS", "--fail", "--max-time", "30", "-A", USER_AGENT, address],
            capture_output=True,
            check=False,
        )
        if done.returncode:
            raise OSError(done.stderr.decode("utf-8", "replace").strip())
        return done.stdout.decode("utf-8")

    def get(self, url, params):
        params = {**params, "format": "json", "formatversion": "2"}
        address = f"{url}?{urlencode(params)}"
        request = Request(address, headers={"User-Agent": USER_AGENT})
        for attempt in range(6):
            try:
                if self.use_curl:
                    data = json.loads(self._curl(address))
                else:
                    with urlopen(request, timeout=30) as response:
                        data = json.load(response)
                time.sleep(PAUSE)
                return data
            except OSError as error:
                # Some Windows Pythons read an expired root from the system
                # store; curl checks the same certificates with the system's
                # own verifier, so use it instead (still verified).
                if isinstance(getattr(error, "reason", error), ssl.SSLCertVerificationError) and shutil.which("curl"):
                    self.use_curl = True
                    continue
                if attempt == 5:
                    raise
                # Wikimedia answers 429 when asked too fast: back off.
                time.sleep(5 * 2**attempt)
        return {}

    @staticmethod
    def _chunks(names, limit=4000):
        """Batches of up to 50 names whose joined, escaped length stays
        short enough for the server to accept the address."""
        chunk, size = [], 0
        for name in names:
            length = len(quote(f"File:{name}|"))
            if chunk and (len(chunk) == BATCH or size + length > limit):
                yield chunk
                chunk, size = [], 0
            chunk.append(name)
            size += length
        if chunk:
            yield chunk

    def file_info(self, names, width=640):
        """Thumbnail, page, author and licence for Commons file names."""
        info = {}
        for chunk in self._chunks(list(names)):
            data = self.get(COMMONS, {
                "action": "query",
                "titles": "|".join(f"File:{name}" for name in chunk),
                "prop": "imageinfo",
                "iiprop": "url|extmetadata",
                "iiurlwidth": str(width),
                "iiextmetadatafilter": "Artist|LicenseShortName",
            })
            query = data.get("query", {})
            back = {step["to"]: step["from"] for step in query.get("normalized", [])}
            for page in query.get("pages", []):
                image = (page.get("imageinfo") or [None])[0]
                if not image:
                    continue
                meta = image.get("extmetadata", {})
                name = back.get(page["title"], page["title"]).removeprefix("File:")
                info[name.replace(" ", "_")] = {
                    "image": image.get("thumburl") or image["url"],
                    "file_page": image["descriptionurl"],
                    "artist": tags_out(meta.get("Artist", {}).get("value"))[:300],
                    "license": tags_out(meta.get("LicenseShortName", {}).get("value"))[:100],
                }
        return info
