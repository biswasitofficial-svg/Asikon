"""Download and verify the exact public inputs used by the reference runs."""
from hashlib import sha256
from urllib.request import urlopen

from src.common import ROOT

GITHUB = ("https://raw.githubusercontent.com/umass-ml4ed/dialogue-kt/"
          "c61f335f89005161b6ef439872cc1735bee26745/data/annotated/")
SOURCES = (
    ("oulad.zip", "https://archive.ics.uci.edu/static/public/349/"
                  "open+university+learning+analytics+dataset.zip",
     "f2ed1902616c1fe8d2824d872c0b7d2d72be435bf0124d077044fe4be2c6d3e4"),
    ("comta_atc.csv", GITHUB + "comta_atc.csv",
     "fdfebc0108bec3f6eab0839a5ccc8b58f24ba4c0e55e2511e67c7116845de9e1"),
    ("COMTA_LICENSE.txt", GITHUB + "COMTA_LICENSE.txt", None),
)


def download():
    directory = ROOT / "data"
    directory.mkdir(exist_ok=True)
    for name, url, expected in SOURCES:
        path = directory / name
        content = path.read_bytes() if path.exists() else urlopen(url, timeout=90).read()
        if expected and sha256(content).hexdigest() != expected:
            raise ValueError(f"Checksum mismatch for {name}. Expected the reference dataset revision.")
        if not path.exists():
            path.write_bytes(content)
        print(f"Verified {name}" if expected else f"Available {name}")


if __name__ == "__main__":
    download()
