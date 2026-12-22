"""Prepare the pinned Apache-2.0 Spanish model for vosk-browser."""
import hashlib
from pathlib import Path
import tarfile
import urllib.request
import zipfile

archive = Path('qa/es.zip')
archive.parent.mkdir(exist_ok=True)
name = 'vosk-model-small-es-0.42'
if not archive.exists():
    urllib.request.urlretrieve(f'https://alphacephei.com/vosk/models/{name}.zip', archive)
if hashlib.sha256(archive.read_bytes()).hexdigest() != '09b239888f633ef2f0b4e09736e3d9936acfd810bc65d53fad45261762c6511f':
    raise ValueError('Unexpected Vosk model checksum')
with zipfile.ZipFile(archive) as source, tarfile.open('dist/es-0.42.tar.gz', 'w:gz', compresslevel=2) as output:
    for item in source.infolist():
        info = tarfile.TarInfo(item.filename.replace(name + '/', 'model/'))
        if item.is_dir():
            info.type = tarfile.DIRTYPE
            info.mode = 0o755
            output.addfile(info)
        else:
            info.size = item.file_size
            with source.open(item) as data:
                output.addfile(info, data)
