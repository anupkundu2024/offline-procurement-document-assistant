"""Call the running local Express app from a terminal."""
import argparse
import json
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--task", choices=("acronyms", "summary"), default="acronyms")
    inputs = parser.add_mutually_exclusive_group()
    inputs.add_argument("--text")
    inputs.add_argument("--file", type=Path)
    parser.add_argument("--model", help="Installed local model tag. Omit for the JavaScript baseline.")
    args = parser.parse_args()
    if args.file:
        text = args.file.read_text(encoding="utf-8")
    elif args.text:
        text = args.text
    else:
        example_path = Path(__file__).resolve().parent / "data" / "test-set.json"
        items = json.loads(example_path.read_text(encoding="utf-8"))["items"]
        text = next(item["text"] for item in items if item["task"] == args.task)

    data = {"task": args.task, "text": text}
    if args.model:
        data.update({"mode": "model", "model": args.model})
    request = Request(
        "http://127.0.0.1:4173/api/analyze",
        data=json.dumps(data).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urlopen(request, timeout=125) as response:
            print(json.dumps(json.load(response), ensure_ascii=False, indent=2))
    except HTTPError as error:
        raise SystemExit(error.read().decode("utf-8")) from error
    except URLError as error:
        raise SystemExit("Start the local Express application with npm start.") from error


if __name__ == "__main__":
    main()
