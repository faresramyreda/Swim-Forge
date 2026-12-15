"""Private object storage, matching src/lib/storage.ts."""
import os, re, shutil
from pathlib import Path

KEY = re.compile(r"^[a-z0-9-]+/[a-z0-9-]+/[a-z0-9._-]+$")

class Local:
    def __init__(self): self.root = Path(os.environ.get("STORAGE_DIR", "./.data/storage")).resolve()
    def _p(self, key):
        if not KEY.match(key) or ".." in key: raise ValueError("bad storage key")
        return self.root / key
    def fetch(self, key, dest): return str(self._p(key))            # no copy needed on a shared disk
    def put(self, src, key, mime):
        p = self._p(key); p.parent.mkdir(parents=True, exist_ok=True); tmp = p.with_suffix(p.suffix + ".part")
        shutil.copyfile(src, tmp); os.replace(tmp, p)
    def delete(self, key):
        p = self._p(key); p.unlink(missing_ok=True); p.with_name(p.name + ".part").unlink(missing_ok=True)
        try: p.parent.rmdir()
        except OSError: pass

class S3:
    def __init__(self):
        import boto3
        from botocore.config import Config
        e = os.environ
        self.b = e["S3_BUCKET"]
        self.c = boto3.client("s3", endpoint_url=e["S3_ENDPOINT"], region_name=e.get("S3_REGION", "auto"), aws_access_key_id=e["S3_ACCESS_KEY_ID"],
                              aws_secret_access_key=e["S3_SECRET_ACCESS_KEY"], config=Config(s3={"addressing_style": "path"}))
    def fetch(self, key, dest): self.c.download_file(self.b, key, dest); return dest
    def put(self, src, key, mime): self.c.upload_file(src, self.b, key, ExtraArgs={"ContentType": mime})
    def delete(self, key): self.c.delete_object(Bucket=self.b, Key=key)

def get(): return S3() if os.environ.get("STORAGE_DRIVER") == "s3" else Local()
