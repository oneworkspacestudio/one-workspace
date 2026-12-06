"""Verify the exact managed My Wardrobe release members before packaging."""
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile


def wardrobe_component(archive, output, pin):
    output.mkdir(parents=True, exist_ok=True)
    paths = {
        'wardrobe': ('MyWardrobe.exe', 'MyWardrobe.exe'),
        'wardrobe-contract': ('compatibility.json', 'docs/MyWardrobe/compatibility.json'),
        'wardrobe-guide': ('README.md', 'docs/MyWardrobe/guide.md'),
        'wardrobe-license': ('LICENSE', 'licenses/MyWardrobe-LICENSE.txt'),
        'wardrobe-notices': ('THIRD-PARTY-NOTICES.txt', 'licenses/MyWardrobe-THIRD-PARTY-NOTICES.txt'),
    }
    version = pin['tag'].removeprefix('v')
    expected = dict(
        id='wardrobe', name='My Wardrobe', version=version,
        source='https://github.com/' + pin['repository'] + '/releases/tag/' + pin['tag'],
        kind='process', package='wardrobe', executable='MyWardrobe.exe',
        port=9051, route='/wardrobe', stripPrefix=True, health='/healthz',
        depends=['accounts', 'drive'], oidc=True, callback='/wardrobe/auth/callback',
        args=['--data', '${DATA}/wardrobe', '--listen', '127.0.0.1:${PORT}', '--origin', '${ORIGIN}/wardrobe', '--no-browser'],
    )
    with ZipFile(archive) as payload:
        if len(payload.namelist()) != len(set(payload.namelist())):
            raise ValueError('Duplicate members in My Wardrobe release')
        contract = json.loads(payload.read('compatibility.json'))
        manifest = json.loads(payload.read('manifest.json'))
        if (contract['version'] != version or contract['id'] != 'wardrobe' or not contract['oidc']
                or contract['storage'] != 'scoped-my-drive-v1' or contract['workspaceInstallerIntegration'] != 25
                or manifest['app'] != expected):
            raise ValueError('My Wardrobe release differs from its managed app contract')
        inputs = {}
        for key, (member, file) in paths.items():
            destination = output / member
            destination.write_bytes(payload.read(member))
            inputs[key] = {'source': str(destination), 'file': file}
    return {'app': expected, 'inputs': inputs}
