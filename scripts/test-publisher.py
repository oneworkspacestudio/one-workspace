import importlib.util
from pathlib import Path
import subprocess
import tempfile
import unittest
import json

spec = importlib.util.spec_from_file_location('publisher', Path(__file__).with_name('publish-github-release.py'))
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)

class PublisherWindowsArguments(unittest.TestCase):
    def test_publisher_requires_current_complete_inventory(self):
        registry=json.loads((publisher.ROOT/'internal/catalog/managed-apps.json').read_text())['apps']
        apps=[dict(id=a['id'],name=a['name'],route=a['route'],oidc=a['oidc'],source='https://github.com/'+a['repository']+'/releases/tag/test') for a in registry if not a.get('independentDistribution')]
        runtime_paths = {**publisher.beacon_package_paths(), **publisher.pipkin_package_paths(), **publisher.myagent_package_paths()}
        packages = {key: dict(file=path) for key, path in runtime_paths.items()}
        candidate = dict(installerIntegration=28, apps=apps, packages=packages)
        publisher.validate_managed_catalog(candidate)
        for missing in ('myagent', 'pipkin', 'beacon', 'wardrobe', 'podcasts', 'gamestudio', 'pet', 'books', 'aiservice', 'sunnymoon', 'mymusic'):
            with self.subTest(missing=missing), self.assertRaisesRegex(RuntimeError, 'inventory differs'):
                publisher.validate_managed_catalog({**candidate, 'apps': [a for a in apps if a['id'] != missing]})
        for older in (16, 23, 25, 26, 27):
            with self.subTest(older=older), self.assertRaisesRegex(RuntimeError, 'current installer contract'):
                publisher.validate_managed_catalog({**candidate, 'installerIntegration': older})
        with self.assertRaisesRegex(RuntimeError, 'separately distributed'):
            publisher.validate_managed_catalog({**candidate, 'packages': {**packages, 'froststock': {}}})
        for missing in ('myagent', 'myagent-guide', 'myagent-license', 'pipkin-runtime', 'beacon-node', 'beacon-server-server.mjs', 'beacon-web-index.html'):
            with self.subTest(missing=missing), self.assertRaisesRegex(RuntimeError, 'package missing'):
                publisher.validate_managed_catalog({**candidate, 'packages': {k: v for k, v in packages.items() if k != missing}})
    def test_large_catalog_uploads_every_asset_once_with_bounded_utf16_commands(self):
        paths = ['C:/Synthetic staging folder \U0001f4e6/' + 'x'*100 + '/workspace-package-' + str(n) + '.bin' for n in range(600)]
        commands = list(publisher.upload_commands('v0.3.0-preview.104', paths))
        self.assertGreater(len(commands), 1)
        self.assertEqual([p for command in commands for p in command[6:]], paths)
        for command in commands:
            self.assertLessEqual(len(subprocess.list2cmdline(command).encode('utf-16-le')) // 2, 24000)
    def test_empty_input_never_starts_an_upload(self):
        self.assertEqual(list(publisher.upload_commands('v1', [])), [])

    def test_only_requested_signed_apks_can_be_published(self):
        with tempfile.TemporaryDirectory() as stage:
            out = Path(stage)
            companion = out / 'OneWorkspace-Android-test.apk'
            companion.touch()
            publisher.validate_apk_inventory(out, companion)
            with self.assertRaisesRegex(RuntimeError, 'APK inventory'):
                publisher.validate_apk_inventory(out, companion, True)
            version, _ = publisher.sunny_moon_version()
            sunny = out / ('SunnyMoon-Android-' + version + '.apk')
            sunny.touch()
            publisher.validate_apk_inventory(out, companion, True)
            with self.assertRaisesRegex(RuntimeError, 'APK inventory'):
                publisher.validate_apk_inventory(out, companion)
            (out / 'stale.APK').touch()
            with self.assertRaisesRegex(RuntimeError, 'APK inventory'):
                publisher.validate_apk_inventory(out, companion, True)
    def test_fieldnotes_requires_the_exact_offline_reader(self):
        with tempfile.TemporaryDirectory() as stage:
            out = Path(stage)
            companion = out / 'OneWorkspace-Android-test.apk'
            companion.touch()
            with self.assertRaisesRegex(RuntimeError, 'APK inventory'):
                publisher.validate_apk_inventory(out, companion, fieldnotes=True)
            version, _ = publisher.fieldnotes_version()
            (out / ('AIFieldnotes-Android-' + version + '.apk')).touch()
            publisher.validate_apk_inventory(out, companion, fieldnotes=True)
            with self.assertRaisesRegex(RuntimeError, 'APK inventory'):
                publisher.validate_apk_inventory(out, companion)

    def test_single_overlong_path_is_refused_before_upload(self):
        with self.assertRaises(RuntimeError):
            list(publisher.upload_commands('v1', ['x'*30000]))

    def test_windows_only_exception_is_limited_to_approved_tags(self):
        with tempfile.TemporaryDirectory() as stage:
            out = Path(stage)
            publisher.validate_release_mode('v0.3.0-preview.132', True, out)
            publisher.validate_release_mode('v0.3.0-preview.137', True, out)
            publisher.validate_release_mode('v0.3.0-preview.138', True, out)
            for tag in ['android-v0.1.0-preview.20', 'v0.3.0-preview.136', 'v0.3.0-preview.139']:
                with self.assertRaisesRegex(RuntimeError, 'limited to the approved'):
                    publisher.validate_release_mode(tag, True, out)
                publisher.validate_release_mode(tag, False, out)

    def test_windows_only_staging_rejects_android_assets(self):
        with tempfile.TemporaryDirectory() as stage:
            out = Path(stage)
            for name in ['companion.APK', 'ANDROID-BUILD.json', 'OneWorkspace-Android-source.zip']:
                asset = out / name
                asset.touch()
                with self.assertRaisesRegex(RuntimeError, 'Remove Android artifacts'):
                    publisher.validate_release_mode('v0.3.0-preview.132', True, out)
                asset.unlink()

if __name__ == '__main__':
    unittest.main()
