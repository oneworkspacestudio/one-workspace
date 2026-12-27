"""Local One Workspace publisher. Called by publish-release.ps1; never runs in Actions."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
REPO = 'oneworkspacestudio/one-workspace'
INDEX_URL = 'https://raw.githubusercontent.com/' + REPO + '/main/updates/releases-v1.json'
WINDOWS_ONLY_EXCEPTIONS = {'v0.3.0-preview.132', 'v0.3.0-preview.137', 'v0.3.0-preview.138'}


def run(args, **kwargs):
    return subprocess.check_output([str(a) for a in args], text=True, encoding='utf-8', **kwargs).strip()


def git(*args):
    return run(['git', '-c', 'safe.directory=' + ROOT.as_posix(), '-C', ROOT] + list(args))


def api(endpoint, payload=None):
    command = ['gh', 'api', 'repos/' + REPO + '/' + endpoint]
    if payload is None:
        return json.loads(run(command))
    # A structured JSON file preserves release-note newlines. Never use shell interpolation.
    with tempfile.TemporaryDirectory(prefix='workspace-publish-') as folder:
        request = Path(folder) / 'request.json'
        request.write_text(json.dumps(payload), encoding='utf-8')
        method = 'PATCH' if re.match(r'^releases/[0-9]+$', endpoint) else 'POST'
        return json.loads(run(command + ['--method', method, '--input', request]))


def sha(path):
    digest = hashlib.sha256()
    with path.open('rb') as source:
        for chunk in iter(lambda: source.read(1048576), b''):
            digest.update(chunk)
    return 'sha256:' + digest.hexdigest()


def verify_assets(release, files):
    remote = {a['name']: a for a in release['assets']}
    if set(remote) != {p.name for p in files}:
        raise RuntimeError('Draft assets differ from the prepared public asset directory')
    for local in files:
        asset = remote[local.name]
        if asset['state'] != 'uploaded' or asset['size'] != local.stat().st_size or asset.get('digest') != sha(local):
            raise RuntimeError('GitHub size/digest verification failed: ' + local.name)


def verify_public_download(url, expected):
    request = urllib.request.Request(url, headers={'User-Agent': 'OneWorkspacePublicReleaseCheck'})
    digest = hashlib.sha256()
    size = 0
    with urllib.request.urlopen(request, timeout=60) as response:
        for chunk in iter(lambda: response.read(1048576), b''):
            digest.update(chunk)
            size += len(chunk)
    if size != expected.stat().st_size or 'sha256:' + digest.hexdigest() != sha(expected):
        raise RuntimeError('Anonymous download did not match ' + expected.name)


def validate_release_mode(tag, desktop_only, out):
    if not desktop_only:
        return
    if tag not in WINDOWS_ONLY_EXCEPTIONS:
        raise RuntimeError('Windows-only publication is limited to the approved tags')
    if any(p.suffix.lower() == '.apk' or
           p.name.lower().startswith(('android', 'oneworkspace-android')) for p in out.iterdir()):
        raise RuntimeError('Remove Android artifacts from the Windows-only staging directory')


def beacon_package_paths():
    engine = ROOT / 'internal/beacondot/engine'
    paths = {
        'beacon': 'BeaconDot.exe',
        'beacon-node': 'BeaconDot/node.exe',
        'beacon-node-license': 'licenses/BeaconDot-Node-LICENSE.txt',
        'beacon-guide': 'docs/BeaconDot/guide.md',
        'beacon-contract': 'docs/BeaconDot/compatibility.json',
    }
    for area in ('server', 'web'):
        for source in (engine / area).iterdir():
            paths[f'beacon-{area}-{source.name}'] = f'BeaconDot/{area}/{source.name}'
    return paths


def pipkin_package_paths():
    return {
        'pipkin': 'PipkinVoiceStudio.exe',
        'pipkin-runtime': 'PipkinVoiceStudio/runtime.zip',
        'pipkin-contract': 'docs/PipkinVoiceStudio/compatibility.json',
        'pipkin-guide': 'docs/PipkinVoiceStudio/guide.md',
    }


def myagent_package_paths():
    return {
        'myagent': 'MyAgent.exe',
        'myagent-guide': 'docs/MyAgent/guide.md',
        'myagent-license': 'licenses/MyAgent-LICENSES.txt',
    }


def validate_managed_catalog(catalog):
    if catalog.get('installerIntegration') != 28:
        raise RuntimeError('Use the current installer contract for complete app-owned runtimes')
    registry = json.loads((ROOT / 'internal/catalog/managed-apps.json').read_text(encoding='utf-8'))['apps']
    independent = {a['id'] for a in registry if a.get('independentDistribution')}
    registry = [a for a in registry if a['id'] not in independent]
    if any(key == app or key.startswith(app + '-') for key in catalog.get('packages', {}) for app in independent):
        raise RuntimeError('The Workspace bundle contains a separately distributed app package')
    apps = {a['id']: a for a in catalog['apps']}
    if len(apps) != len(catalog['apps']) or set(apps) != {a['id'] for a in registry}:
        raise RuntimeError('Release inventory differs from managed-apps.json; complete every managed app before publishing')
    for expected in registry:
        app = apps[expected['id']]
        if any(app.get(k, False if k == 'oidc' else '') != expected[k] for k in ['name', 'route', 'oidc']):
            raise RuntimeError('Managed app contract drift: ' + expected['id'])
        if not app['source'].startswith('https://github.com/' + expected['repository'] + '/'):
            raise RuntimeError('Managed app source drift: ' + expected['id'])
    packages = catalog.get('packages', {})
    for identifier, path in beacon_package_paths().items():
        if packages.get(identifier, {}).get('file') != path:
            raise RuntimeError('Beacon Dot runtime package missing or misplaced: ' + identifier)
    for identifier, path in pipkin_package_paths().items():
        if packages.get(identifier, {}).get('file') != path:
            raise RuntimeError('Pipkin Voice Studio runtime package missing or misplaced: ' + identifier)
    for identifier, path in myagent_package_paths().items():
        if packages.get(identifier, {}).get('file') != path:
            raise RuntimeError('My Agent package missing or misplaced: ' + identifier)


def upload_commands(tag, paths, limit=24000):
    """Stay below Windows' UTF-16 CreateProcess command-line limit."""
    prefix = ['gh', 'release', 'upload', tag, '--repo', REPO]
    def length(args):
        return len(subprocess.list2cmdline(args).encode('utf-16-le')) // 2
    batch = []
    for path in paths:
        path = str(path)
        if length(prefix + [path]) > limit:
            raise RuntimeError('Release asset path is too long; choose a shorter staging folder')
        if batch and length(prefix + batch + [path]) > limit:
            yield prefix + batch
            batch = []
        batch.append(path)
    if batch:
        yield prefix + batch


def prepare_package_assets(out):
    catalog = json.loads((out / 'catalog.json').read_text(encoding='utf-8'))
    validate_managed_catalog(catalog)
    with zipfile.ZipFile(out / 'workspace-bundle.zip') as bundle:
        for key, package in catalog['packages'].items():
            if not re.fullmatch(r'[A-Za-z0-9_.-]{1,180}', key):
                raise RuntimeError('Unsafe package asset identifier')
            dest = out / ('workspace-package-' + key + '.bin')
            with bundle.open(package['file']) as src, dest.open('wb') as target:
                shutil.copyfileobj(src, target)
            if dest.stat().st_size != package['size'] or sha(dest) != 'sha256:' + package['sha256']:
                raise RuntimeError('Independent package checksum mismatch: ' + key)

def sunny_moon_version():
    build = (ROOT / 'android/sunnymoon/build.gradle').read_text(encoding='utf-8')
    return re.search(r"versionName\s+'([^']+)'", build).group(1), int(re.search(r'versionCode\s+(\d+)', build).group(1))


def fieldnotes_version():
    build = (ROOT / 'android/fieldnotes/build.gradle').read_text(encoding='utf-8')
    return re.search(r"versionName\s+'([^']+)'", build).group(1), int(re.search(r'versionCode\s+(\d+)', build).group(1))


def validate_apk_inventory(out, companion, sunny_moon=False, fieldnotes=False):
    allowed = {companion.name}
    if sunny_moon:
        version, _ = sunny_moon_version()
        allowed.add('SunnyMoon-Android-' + version + '.apk')
    if fieldnotes:
        version, _ = fieldnotes_version()
        allowed.add('AIFieldnotes-Android-' + version + '.apk')
    actual = {p.name for p in out.iterdir() if p.suffix.lower() == '.apk'}
    if actual != allowed:
        raise RuntimeError('APK inventory differs from the requested signed Android builds')


def prepare_sunny_moon_assets(out, tools, policy, source, tree):
    version, code = sunny_moon_version()
    apk = out / ('SunnyMoon-Android-' + version + '.apk')
    signature = run([tools / ('apksigner.bat' if sys.platform == 'win32' else 'apksigner'), 'verify', '--verbose', '--print-certs', apk])
    certs = re.findall(r'Signer #\d+ certificate SHA-256 digest:\s*([a-f0-9]{64})', signature)
    if certs != [policy['certificateSHA256']]:
        raise RuntimeError('Sunny & Moon APK must use the approved permanent Android key')
    badging = run([tools / ('aapt2.exe' if sys.platform == 'win32' else 'aapt2'), 'dump', 'badging', apk])
    if not re.search(r"package: name='uk.co.m8e.sunnymoon' versionCode='" + str(code) + r"' versionName='" + re.escape(version) + "'", badging):
        raise RuntimeError('Sunny & Moon APK package/version does not match its source')
    provenance = dict(schema=1, sourceCommit=source, androidTree=tree,
                      webTree=git('rev-parse', 'HEAD:internal/sunnymoon/web'))
    with zipfile.ZipFile(apk) as archive:
        if json.loads(archive.read('assets/sunny-moon-release.json')) != provenance:
            raise RuntimeError('Sunny & Moon APK provenance differs from the committed game')
        for name in ['assets/game/app.mjs', 'assets/game/device-routine.mjs', 'assets/licenses/APACHE-2.0.txt', 'assets/licenses/THIRD-PARTY-NOTICES.txt', 'assets/licenses/DM-Sans-OFL.txt']:
            archive.getinfo(name)
    (out / 'SUNNYMOON-BUILD.json').write_text(json.dumps(dict(provenance, applicationId='uk.co.m8e.sunnymoon',
        versionName=version, versionCode=code, apk=apk.name, apkSHA256=sha(apk)[7:], certificateSHA256=certs[0]), indent=2) + '\n', encoding='utf-8')
    (out / 'SUNNYMOON-SIGNATURE.txt').write_text(signature + '\n', encoding='utf-8')
    shutil.copyfile(ROOT / 'android/sunnymoon/README.md', out / 'SUNNYMOON.md')
    return apk


def prepare_fieldnotes_assets(out, tools, policy, source, tree):
    version, code = fieldnotes_version()
    apk = out / ('AIFieldnotes-Android-' + version + '.apk')
    signature = run([tools / ('apksigner.bat' if sys.platform == 'win32' else 'apksigner'), 'verify', '--verbose', '--print-certs', apk])
    certs = re.findall(r'Signer #\d+ certificate SHA-256 digest:\s*([a-f0-9]{64})', signature)
    if certs != [policy['certificateSHA256']]:
        raise RuntimeError('AI Fieldnotes APK must use the approved permanent Android key')
    aapt = tools / ('aapt2.exe' if sys.platform == 'win32' else 'aapt2')
    badging = run([aapt, 'dump', 'badging', apk])
    if not re.search(r"package: name='uk.co.m8e.fieldnotes' versionCode='" + str(code) + r"' versionName='" + re.escape(version) + "'", badging):
        raise RuntimeError('AI Fieldnotes APK package/version does not match its source')
    if 'android.permission.INTERNET' in run([aapt, 'dump', 'permissions', apk]):
        raise RuntimeError('The offline reader must have no network permission')
    provenance = dict(schema=1, sourceCommit=source, androidTree=tree,
                      webTree=git('rev-parse', 'HEAD:internal/fieldnotes/ui/dist'))
    with zipfile.ZipFile(apk) as archive:
        if json.loads(archive.read('assets/fieldnotes-release.json')) != provenance:
            raise RuntimeError('AI Fieldnotes APK provenance differs from the committed reader')
        for name in ['index.html', 'main.js', 'main.css', 'THIRD-PARTY-NOTICES.txt']:
            if archive.read('assets/reader/' + name) != (ROOT / 'internal/fieldnotes/ui/dist' / name).read_bytes():
                raise RuntimeError('AI Fieldnotes reader asset differs from source: ' + name)
        archive.getinfo('assets/licenses/READER-NOTICES.txt')
    (out / 'FIELDNOTES-ANDROID-BUILD.json').write_text(json.dumps(dict(provenance,
        applicationId='uk.co.m8e.fieldnotes', versionName=version, versionCode=code, apk=apk.name,
        apkSHA256=sha(apk)[7:], certificateSHA256=certs[0]), indent=2) + '\n', encoding='utf-8')
    (out / 'FIELDNOTES-ANDROID-SIGNATURE.txt').write_text(signature + '\n', encoding='utf-8')
    return apk


def prepare_android_assets(out, sdk, tag, source, sunny_moon=False, fieldnotes=False):
    tree = git('rev-parse', 'HEAD:android')
    policy = json.loads((ROOT / 'android/release-policy.json').read_text(encoding='utf-8'))
    assert policy['schema'] == 1 and policy['requireAPKForEveryRelease'] is True
    version_file = (ROOT / 'android/app/build.gradle').read_text(encoding='utf-8')
    version = re.search(r"versionName\s+'([^']+)'", version_file).group(1)
    code = int(re.search(r'versionCode\s+(\d+)', version_file).group(1))
    if tag.startswith('android-') and tag != 'android-v' + version:
        raise RuntimeError('Android release tag must match versionName')
    apk = out / ('OneWorkspace-Android-' + version + '.apk')
    if not apk.is_file():
        raise RuntimeError('Required signed companion APK is missing')
    validate_apk_inventory(out, apk, sunny_moon, fieldnotes)
    tools = sorted((p for p in (sdk / 'build-tools').iterdir() if re.fullmatch(r'\d+\.\d+\.\d+', p.name)), key=lambda p: tuple(map(int, p.name.split('.'))))[-1]
    signature = run([tools / ('apksigner.bat' if sys.platform == 'win32' else 'apksigner'), 'verify', '--verbose', '--print-certs', apk])
    certs = re.findall(r'Signer #\d+ certificate SHA-256 digest:\s*([a-f0-9]{64})', signature)
    if certs != [policy['certificateSHA256']]:
        raise RuntimeError('APK is not signed with the approved permanent Android key')
    badging = run([tools / ('aapt2.exe' if sys.platform == 'win32' else 'aapt2'), 'dump', 'badging', apk])
    if not re.search(r"package: name='" + re.escape(policy['applicationId']) + r"' versionCode='" + str(code) + r"' versionName='" + re.escape(version) + "'", badging):
        raise RuntimeError('APK package/version does not match this source')
    with zipfile.ZipFile(apk) as archive:
        provenance = json.loads(archive.read('assets/workspace-release.json'))
        if provenance != {'schema': 1, 'sourceCommit': source, 'androidTree': tree}:
            raise RuntimeError('APK provenance does not match the committed release source')
        for name in ['assets/licenses/APACHE-2.0.txt', 'assets/licenses/THIRD-PARTY-NOTICES.txt']:
            archive.getinfo(name)
    if sunny_moon:
        prepare_sunny_moon_assets(out, tools, policy, source, tree)
    if fieldnotes:
        prepare_fieldnotes_assets(out, tools, policy, source, tree)
    android_sources = ['android', 'internal/sunnymoon/web', 'internal/sunnymoon/DM-Sans-OFL.txt',
                       'scripts/build-android.ps1', 'scripts/build-sunny-moon-android.ps1', 'LICENSE', 'NOTICE',
                       'internal/fieldnotes/ui', 'scripts/build-fieldnotes-android.ps1', 'docs/branding/ai_fieldnotes-192.png']
    run(['git', '-c', 'safe.directory=' + ROOT.as_posix(), '-C', ROOT, 'archive', '--format=zip',
         '--prefix=one-workspace-android/', '--output=' + str(out / 'OneWorkspace-Android-source.zip'),
         source, *android_sources])
    for src, name in [('android/README.md', 'ANDROID.md'), ('android/app/src/main/assets/licenses/THIRD-PARTY-NOTICES.txt', 'ANDROID-NOTICES.txt'), ('LICENSE', 'ANDROID-LICENSE.txt')]:
        shutil.copyfile(ROOT / src, out / name)
    (out / 'ANDROID-SIGNATURE.txt').write_text(signature + '\n', encoding='utf-8')
    manifest = {'schema': 1, 'applicationId': policy['applicationId'], 'versionName': version, 'versionCode': code, 'sourceCommit': source, 'androidTree': tree, 'apk': apk.name, 'apkSHA256': sha(apk)[7:], 'certificateSHA256': certs[0], 'builtLocally': True, 'githubActionsUsed': False, 'checks': ['signature', 'package/version', 'embedded-source-provenance', 'embedded-licenses']}
    (out / 'ANDROID-BUILD.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    return apk


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tag', required=True)
    parser.add_argument('--assets', type=Path, required=True)
    parser.add_argument('--notes', type=Path, required=True)
    parser.add_argument('--title', default='')
    parser.add_argument('--sdk', type=Path, required=True)
    parser.add_argument('--desktop-only', action='store_true')
    parser.add_argument('--sunny-moon', action='store_true')
    parser.add_argument('--fieldnotes', action='store_true')
    args = parser.parse_args()
    if (args.fieldnotes and args.desktop_only) or (args.tag == 'v0.3.0-preview.145' and not args.fieldnotes):
        raise RuntimeError('AI Fieldnotes requires the signed offline reader and companion APKs')
    if args.sunny_moon and (args.desktop_only or not args.tag.startswith('android-')):
        raise RuntimeError('Sunny & Moon requires an Android release with the signed companion')
    if not re.fullmatch(r'(android-)?v[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?', args.tag):
        raise RuntimeError('Use an Android or Workspace version tag')
    if git('status', '--porcelain'):
        raise RuntimeError('Release source must be committed and clean')
    source = git('rev-parse', 'HEAD')
    tag_ref = 'refs/tags/' + args.tag
    refs = dict((line.split()[1], line.split()[0]) for line in git('ls-remote', 'origin', tag_ref, tag_ref + '^{}').splitlines())
    if refs and refs.get(tag_ref + '^{}', refs.get(tag_ref)) != source:
        raise RuntimeError('Existing tag points to different source; use a new release tag')
    out = args.assets.resolve()
    validate_release_mode(args.tag, args.desktop_only, out)
    if not args.tag.startswith('android-'):
        build_metadata = out / 'managed-build.json'
        if build_metadata.exists() and json.loads(build_metadata.read_text()).get('candidate'):
            raise RuntimeError('Candidate acceptance builds cannot be published; rebuild from the published component pins')
        for name in ['WorkspaceSetup-windows-amd64.exe', 'Workspace.exe', 'catalog.json', 'workspace-bundle.zip']:
            if not (out / name).is_file():
                raise RuntimeError('Workspace release is missing ' + name)
        if json.loads((out / 'catalog.json').read_text(encoding='utf-8'))['version'] != args.tag[1:]:
            raise RuntimeError('Workspace catalog version does not match release tag')
    if api('actions/permissions')['enabled'] is not False:
        raise RuntimeError('Keep GitHub Actions disabled before publishing locally')
    if api('commits/' + source)['sha'] != source:
        raise RuntimeError('Push the intended source before publishing')
    notes = args.notes.read_text(encoding='utf-8').strip()
    if not notes:
        raise RuntimeError('Release notes are required')
    existing = []
    # Smaller pages keep the API response bounded as suite asset counts grow.
    # Drafts appear in the list, including drafts that have no public Git tag.
    for page in range(1, 26):
        releases = api(f'releases?per_page=4&page={page}')
        existing = [r for r in releases if r['tag_name'] == args.tag]
        if existing or len(releases) < 4:
            break
    if existing and (not existing[0]['draft'] or existing[0]['target_commitish'] != source):
        raise RuntimeError('Published releases are immutable; choose a new tag. A draft must match this source.')
    public_asset = out / 'catalog.json' if args.desktop_only else prepare_android_assets(out, args.sdk, args.tag, source, args.sunny_moon, args.fieldnotes)
    if not args.tag.startswith('android-'):
        prepare_package_assets(out)
    files = sorted(p for p in out.iterdir() if p.is_file() and p.name not in ['SHA256SUMS', 'SHA256SUMS.txt'])
    for path in files:
        if path.suffix.lower() in ['.p12', '.jks', '.keystore', '.dpapi', '.db', '.log'] or path.name.startswith('.'):
            raise RuntimeError('Keep private material out of the public staging directory: ' + path.name)
    sums = out / 'SHA256SUMS.txt'
    sums.write_text(''.join(sha(p)[7:] + '  ' + p.name + '\n' for p in files), encoding='utf-8')
    files.append(sums)
    version_tag = args.tag[len('android-'):] if args.tag.startswith('android-') else args.tag
    release = existing[0] if existing else api('releases', {'tag_name': args.tag, 'target_commitish': source, 'name': args.title or args.tag, 'body': notes, 'draft': True, 'prerelease': '-' in version_tag, 'make_latest': 'false'})
    remote = {a['name']: a for a in release['assets']}
    missing = []
    for path in files:
        asset = remote.get(path.name)
        if asset:
            if asset.get('digest') != sha(path) or asset['size'] != path.stat().st_size:
                raise RuntimeError('Existing draft asset differs; review it before retrying: ' + path.name)
        else:
            missing.append(path)
    if missing:
        # Independent immutable draft assets can upload in parallel. Two bounded
        # command batches keep Windows argument limits and avoid serializing both
        # large installer/bundle transfers behind all the small licence files.
        with ThreadPoolExecutor(max_workers=2) as pool:
            pending = [pool.submit(subprocess.run, command, check=True) for command in upload_commands(args.tag, missing)]
            for result in pending:
                result.result()
    verify_assets(api('releases/' + str(release['id'])), files)
    release = api('releases/' + str(release['id']), {'draft': False})
    if api('commits/' + args.tag)['sha'] != source:
        raise RuntimeError('Published tag does not resolve to the intended source')
    verify_public_download('https://github.com/' + REPO + '/releases/download/' + args.tag + '/' + public_asset.name, public_asset)
    if args.sunny_moon:
        sunny_version, _ = sunny_moon_version()
        sunny_apk = out / ('SunnyMoon-Android-' + sunny_version + '.apk')
        verify_public_download('https://github.com/' + REPO + '/releases/download/' + args.tag + '/' + sunny_apk.name, sunny_apk)
    if args.fieldnotes:
        reader_version, _ = fieldnotes_version()
        reader_apk = out / ('AIFieldnotes-Android-' + reader_version + '.apk')
        verify_public_download('https://github.com/' + REPO + '/releases/download/' + args.tag + '/' + reader_apk.name, reader_apk)
    # Promotion is part of the supported publication flow. Do not move the source tag.
    subprocess.run([sys.executable, str(ROOT / 'scripts/publish-update-index.py')], cwd=str(ROOT), check=True)
    git('add', 'updates/releases-v1.json')
    changed = subprocess.run(['git', '-c', 'safe.directory=' + ROOT.as_posix(), '-C', str(ROOT), 'diff', '--cached', '--quiet', '--', 'updates/releases-v1.json']).returncode
    if changed == 1:
        git('commit', '-m', 'Promote ' + args.tag + ' [skip ci]', '--', 'updates/releases-v1.json')
        print(git('push', 'origin', 'HEAD:main'), flush=True)
    elif changed != 0:
        raise RuntimeError('Cannot inspect channel promotion')
    # Exact URL used by installers; fail clearly if CDN propagation still needs a retry.
    with urllib.request.urlopen(urllib.request.Request(INDEX_URL, headers={'User-Agent': 'OneWorkspacePublicReleaseCheck'}), timeout=60) as response:
        promoted = json.load(response)
    rows = promoted['repositories'][REPO]
    if not any(r['tag_name'] == args.tag and any(a['name'] == public_asset.name and a['digest'] == sha(public_asset) for a in r['assets']) for r in rows):
        raise RuntimeError('Release is published and index pushed; public CDN is still propagating. Verify the exact public index URL before announcing delivery.')
    if args.sunny_moon and not any(r['tag_name'] == args.tag and any(a['name'] == sunny_apk.name and a['digest'] == sha(sunny_apk) for a in r['assets']) for r in rows):
        raise RuntimeError('Sunny & Moon APK is missing from the public update channel')
    if args.fieldnotes and not any(r['tag_name'] == args.tag and any(a['name'] == reader_apk.name and a['digest'] == sha(reader_apk) for a in r['assets']) for r in rows):
        raise RuntimeError('AI Fieldnotes APK is missing from the public update channel')
    result = {'url': release['html_url'], 'assetsVerified': len(files), 'publicChannelVerified': True}
    if args.desktop_only:
        result['anonymousAssetVerified'] = public_asset.name
    else:
        result.update(apk=public_asset.name, anonymousAPKVerified=True)
    print(json.dumps(result))


if __name__ == '__main__':
    main()
