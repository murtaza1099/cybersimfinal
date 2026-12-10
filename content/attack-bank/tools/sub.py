def sub(f,pairs):
    s=open(f).read()
    for a,b in pairs:
        assert s.count(a)==1,(f,a[:90]); s=s.replace(a,b)
    open(f,'w').write(s)
def rline(f,start,new):
    L=open(f).read().split('\n'); idx=[i for i,l in enumerate(L) if l.startswith(start)]
    assert len(idx)==1,(f,start,idx); L[idx[0]]=new; open(f,'w').write('\n'.join(L))
