"""Optional upload of public static assets only. Requires boto3 and AWS credentials."""
import argparse,mimetypes
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('bucket')
p.add_argument('--upload',action='store_true')
args=p.parse_args()
if args.upload:
    import boto3
    s3=boto3.client('s3')
for folder in ['static/art','static/models']:
    for path in sorted(Path(folder).iterdir()):
        if path.is_symlink() or path.suffix not in ('.webp','.mp4','.glb'):continue
        print(path)
        if args.upload:
            s3.upload_file(str(path),args.bucket,str(path),ExtraArgs={'ContentType':mimetypes.guess_type(str(path))[0] or 'application/octet-stream'})
