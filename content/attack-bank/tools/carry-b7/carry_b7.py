import json,glob,re
B='/mnt/project-files/bank'
src=open(f'{B}/batch-07-review/P5-redteam-review.md').read()
for tid in ('software-engineer-take-home-repo-twin','it-ceo-password-reset-twin','it-vendor-swag-usb-twin'):
    line=[l for l in src.splitlines() if l.startswith('| '+tid)][0]
    note=re.search(r'`(never-lesson qualified by decision:[^`]*)`',line).group(1)
    f=glob.glob(f'{B}/batch-0*/{tid}.json')[0]; r=json.load(open(f))
    rn=r['bank'].setdefault('reviewNotes',[])
    if note not in rn: rn.append(note)
    json.dump(r,open(f,'w'),indent=2,ensure_ascii=False); print(tid,'|',note)
