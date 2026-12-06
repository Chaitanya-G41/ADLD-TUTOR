"""Validate a candidate question file without publishing or overwriting content."""
import argparse
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'packages/engines-py'))
from content import load_questions

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('path', type=Path)
    args = parser.parse_args()
    try:
        questions = load_questions(args.path)
    except (ValueError, OSError) as error:
        parser.exit(1, f'Content validation failed: {error}\n')
    print(f'Validated {len(questions)} questions. No content was published.')
