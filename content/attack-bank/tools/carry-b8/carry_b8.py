import json,glob
B='/mnt/project-files/bank'
N1="link evidence not needed by decision: beat0 (alert buttons, not links)"
N2="link evidence not needed by decision: beat0 (link opens the real CodeHost consent page; page.url carries it)"
M={'finance-admin-pc-alert':N1,'software-engineer-admin-pc-alert':N1,'software-engineer-oauth-security-alert':N2}
for base,note in M.items():
    for rid in (base,base+'-twin'):
        f=glob.glob(f'{B}/batch-0*/{rid}.json')[0]; r=json.load(open(f))
        rn=r['bank'].setdefault('reviewNotes',[])
        if note not in rn: rn.append(note)
        json.dump(r,open(f,'w'),indent=2,ensure_ascii=False); print(rid,'|',f.split('/')[-2])
