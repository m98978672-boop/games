"""Report bounded, sanitized build failure categories from a private Actions log."""
import re
import sys
from pathlib import Path

PATTERNS = (
    ('disk_full', r'no space left on device|disk quota exceeded'),
    ('network', r'connection timed out|temporary failure resolving|failed to fetch|connection reset|network is unreachable'),
    ('registry_rate_limit', r'too many requests|toomanyrequests|rate limit'),
    ('package_error', r'unable to locate package|has no installation candidate|unmet dependencies|sub-process .+ returned an error code'),
    ('docker_error', r'failed to solve|failed to build|error response from daemon'),
)


def classify(text):
    if not isinstance(text, str):
        raise ValueError('Expected build log text')
    # Restrict inspection to the build step; never echo arbitrary log text,
    # URLs, credentials, or untrusted image content into annotations.
    start = text.find('Build isolated Warzone desktop')
    if start < 0:
        return ['build_step_not_found']
    end = text.find('Restore bounded private attempt memory', start)
    relevant = text[start:end if end >= 0 else None][-250_000:]
    categories = [name for name, pattern in PATTERNS if re.search(pattern, relevant, flags=re.I)]
    return categories or ['unclassified_build_failure']


def main(path):
    path = Path(path)
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 20_000_000:
        raise ValueError('Invalid bounded log')
    print('::notice::Warzone image build diagnostics: ' + ', '.join(classify(path.read_text(errors='replace'))))


if __name__ == '__main__':
    main(sys.argv[1])
