# In a real session: does X notice that the pointer leaves Nobi's window, moved by a relative mouse?
import sys,time; sys.path.insert(0,sys.path[0])
sys.argv=['x','0']
import kole, el
def pos(X,Y): el.to(X,Y,6)
import ctypes as C
SCALE=2.0
def on(cx,cy): pos(cx,cy+4); time.sleep(.4); pos(cx+2,cy); time.sleep(.6)
W=1728
for dest in ((400,700),(W/2,560),(W/2,250)):
    on(W/2,48); a=kole.q(); pos(*dest); time.sleep(.8); b=kole.q(); print(dest,'on',a,'off',b,kole.devs(),flush=True)
