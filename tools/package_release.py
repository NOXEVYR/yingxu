"""Package an explicit public-file allowlist; include only verified private runtime archives, never user data."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import zipfile
try:
    from .build_identity import read_identity, require_native_identity
except ImportError:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from build_identity import read_identity, require_native_identity

ROOT = Path(__file__).resolve().parents[1]
FIXED = (
    'docs/release-0.4.45.md', 'tests/ai_call_mock_http.py', 'tests/aihub_mock_http.py',
    'README.md', 'RUNNING.md', 'LICENSE', 'AGENTS.md', 'API_CONTRACT.md', '.gitignore', '.gitattributes',
    'server.py', 'macos_app.py', 'launcher.pyw', 'start.vbs', 'Stop-YingXu.ps1', 'YingXu.exe',
    'desktop/RuntimeCheck.cs', 'desktop/Core.cs', 'desktop/Program.cs', 'desktop/Tests.cs', 'desktop/build.py',
    'desktop/Integration.cs', 'desktop/FolderForegroundTests.cs', 'desktop/Set-OpenWith.ps1', 'desktop/LifecycleTests.cs',
    'desktop/SingleInstanceTests.cs', 'desktop/QuickReader.cs', 'desktop/QuickXMindDocument.cs', 'desktop/QuickXMindTests.cs', 'desktop/QuickReaderTests.cs', 'desktop/VideoFrameTests.cs', 'desktop/QuickWindowChrome.cs', 'desktop/QuickVideoResource.cs',
    'desktop/Capture.cs', 'desktop/CaptureTests.cs', 'desktop/IncrementalInstallTests.cs',
    'desktop/IsolatedStartup.cs', 'desktop/IsolatedStartupTests.cs', 'desktop/README-isolated-startup.md',
    'tools/canvas-editor/Excalidraw-LICENSE.txt', 'tools/canvas-editor/FONT-LICENSES.txt',
    'tools/canvas-editor/package.json', 'tools/canvas-editor/pnpm-lock.yaml', 'tools/canvas-editor/build.mjs', 'tools/canvas-editor/host.css', 'tools/canvas-editor/entry.jsx',
    'tools/canvas-editor/selection-contrast-plugin.mjs', 'tools/canvas-editor/font-url-plugin.mjs', 'tools/canvas-editor/local-assets.js', 'tools/canvas-editor/scene-tracker.js', 'tools/canvas-editor/animation-gate.js',
    'tools/markdown-editor/package.json', 'tools/markdown-editor/package-lock.json', 'tools/markdown-editor/build.mjs',
    'frontend/live-markdown-source.mjs', 'frontend/live-markdown.LICENSE.txt', 'frontend/live-markdown.manifest.json',
    'desktop/make_icon.py', 'desktop/brand.svg', 'desktop/brand.ico', 'desktop/brand.icns',
    'desktop/app.manifest', 'desktop/WebView2-LICENSE.txt',
    'frontend/selection-crosshair.svg', 'docs/long-reading-20261023.md', 'docs/local-update-0.4.42.md', 'docs/local-update-0.4.43.md',
    'tools/video_review_quality_smoke.py', 'tools/video_review_lifecycle_smoke.py', 'tools/video_controls_smoke.py',
    'tools/selection_contrast_smoke.py', 'tools/canvas_selection_contrast_smoke.py',
    'tools/video_smoke.py', 'tools/video_frames_smoke.py', 'tools/video_frames_benchmark.py', 'tools/video_frames_background_smoke.py', 'tools/video_showcase.py', 'tools/make_video_fixtures.py', 'tools/benchmark.py', 'tools/package_release.py', 'tools/verify_release.py',
    'tools/prepare_runtime.py', 'tools/runtime-lock.json', 'tools/build_identity.py', 'tools/verify_release_native.py', 'THIRD_PARTY_NOTICES.md',
    'docs/stability-audit-2026-09-27.md', 'docs/skill-workflow.md', 'docs/ai-collaboration.md',
    'docs/video-player-candidate.md', 'docs/release-0.4.36.md', 'docs/release-0.4.37.md', 'docs/xmind.md', 'docs/release-0.4.29.md', 'docs/release-0.4.30.md', 'docs/release-0.4.31.md', 'tests/fixtures/xmind-workspace-runner.js', 'tests/fixtures/video-cfr.mp4',
    'docs/project-folder-import.md', 'docs/incremental-updates.md', 'MIGRATION.md', 'docs/完整包验收.md', 'docs/功能指南.md', 'docs/安装与运行.md', 'docs/开发说明.md', 'docs/assets/workspace-map.svg',
)
PATTERNS = ('yingxu/*.py', 'frontend/*.html', 'frontend/*.css', 'frontend/*.js',
            'tests/test_*.py', 'tests/frontend_*.cjs', 'frontend/canvas/**/*.js', 'frontend/canvas/**/*.css', 'frontend/canvas/**/*.html', 'frontend/canvas/**/*.woff2', 'frontend/canvas/**/*.woff', 'frontend/canvas/**/*.ttf', 'frontend/canvas/**/*.json', 'frontend/canvas/**/*.txt', 'frontend/canvas/**/*.yaml', 'frontend/canvas/**/*.LEGAL.txt')
TEXT_SUFFIXES = {'.md', '.py', '.pyw', '.js', '.cjs', '.mjs', '.css', '.html', '.cs', '.ps1', '.vbs', '.json', '.txt', '.manifest', '.svg'}


def files_to_package():
    paths = {ROOT / relative for relative in FIXED}
    for pattern in PATTERNS:
        paths.update(ROOT.glob(pattern))
    for path in sorted(paths):
        if not path.is_file() or path.is_symlink():
            raise ValueError(f'Missing or unsafe release member: {path.relative_to(ROOT)}')
        if path.suffix in TEXT_SUFFIXES:
            raw = path.read_bytes()
            text = raw.decode('utf-16' if raw.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig')
            if re.search(r'(?i)(?:[A-Z]:[\\/]Users[\\/](?!Public(?:[\\/]|$))|F:[\\/]AI(?:[\\/]|$))', text):
                raise ValueError(f'Personal absolute path in {path.relative_to(ROOT)}')
        yield path


def runtime_files(folder):
    manifest = folder / 'RUNTIME_MANIFEST.json'
    data = json.loads(manifest.read_text(encoding='utf-8'))
    if data['sources'] != json.loads((ROOT / 'tools/runtime-lock.json').read_text(encoding='utf-8')):
        raise ValueError('Runtime source lock differs from release')
    expected = {'RUNTIME_MANIFEST.json'}
    for item in data['files']:
        path = folder / item['path']
        if not path.resolve().is_relative_to(folder.resolve()) or path.is_symlink():
            raise ValueError('Unsafe runtime member')
        if path.stat().st_size != item['bytes'] or hashlib.sha256(path.read_bytes()).hexdigest() != item['sha256']:
            raise ValueError('Modified runtime member: ' + item['path'])
        expected.add(item['path'])
        yield path, 'runtime/' + item['path']
    actual = {p.relative_to(folder).as_posix() for p in folder.rglob('*') if p.is_file()}
    if actual != expected:
        raise ValueError('Unlisted files in runtime; do not package a used environment')
    yield manifest, 'runtime/RUNTIME_MANIFEST.json'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime-dir', type=Path, default=ROOT / 'runtime')
    parser.add_argument('--output-dir', type=Path, default=ROOT / 'releases')
    args = parser.parse_args()
    identity = read_identity(ROOT)
    require_native_identity(ROOT / 'YingXu.exe', identity)
    version = identity.version
    target = args.output_dir
    target.mkdir(exist_ok=True)
    package = target / f'YingXu-v{version}-Windows-x64.zip'
    paths = [(p, p.relative_to(ROOT).as_posix()) for p in files_to_package()]
    paths += list(runtime_files(args.runtime_dir))
    manifest = {
        'application': 'YingXu', 'version': version, 'root': 'YingXu/',
        'build_revision': identity.build_revision,
        'icon_revision': 'viewfinder-v1',
        'icon_sha256': hashlib.sha256((ROOT / 'desktop/brand.ico').read_bytes()).hexdigest(),
        'source_commit': os.environ.get('GITHUB_SHA', ''),
        'architecture': 'Windows x64', 'python_bundled': True,
        'requirements': ['Windows 10 22H2 / Windows 11 x64'],
        'bundled': ['CPython 3.13.15', 'Pillow 12.3.0', 'FFmpeg / ffprobe 9.0.1', 'WebView2 152.0.4191.62 x64'],
        'system_component': '.NET Framework 4.8, included in supported Windows versions',
        'files': [{'path': name, 'bytes': p.stat().st_size,
                   'sha256': hashlib.sha256(p.read_bytes()).hexdigest()} for p, name in paths],
    }
    manifest_bytes = json.dumps(manifest, ensure_ascii=False, indent=2).encode('utf-8')
    with zipfile.ZipFile(package, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path, name in paths:
            archive.write(path, 'YingXu/' + name)
        archive.writestr('YingXu/RELEASE_MANIFEST.json', manifest_bytes)
    result = {'file': package.name, 'version': version, 'bytes': package.stat().st_size,
              'sha256': hashlib.sha256(package.read_bytes()).hexdigest(),
              'release_manifest_sha256': hashlib.sha256(manifest_bytes).hexdigest(),
              'build_revision': manifest['build_revision'],
              'entries': len(paths) + 1, 'root': 'YingXu/', 'contains_user_data': False,
              'python_bundled': True, 'icon_revision': manifest['icon_revision'],
              'icon_sha256': manifest['icon_sha256'], 'source_commit': manifest['source_commit']}
    (target / f'YingXu-v{version}-manifest.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    (target / f'YingXu-v{version}-SHA256.txt').write_text(f"{result['sha256']}  {package.name}\n", encoding='ascii')
    print(json.dumps(result, ensure_ascii=False))


if __name__ == '__main__':
    main()
