# el.py: a pointer in a mutter that runs without a screen, by its own remote desktop interface
import sys, time
import gi
gi.require_version('Gio','2.0')
from gi.repository import Gio, GLib
bus=Gio.bus_get_sync(Gio.BusType.SESSION,None)
N='org.gnome.Mutter.RemoteDesktop'
def call(path,iface,m,args=None):
    return bus.call_sync(N,path,iface,m,args,None,0,5000,None)
s=call('/org/gnome/Mutter/RemoteDesktop',N,'CreateSession').unpack()[0]
I=N+'.Session'
call(s,I,'Start')
at=[0,0]
def rel(dx,dy): call(s,I,'NotifyPointerMotionRelative',GLib.Variant('(dd)',(float(dx),float(dy))))
def to(x,y,steps=8,pause=0.012):
    x0,y0=at
    for i in range(1,steps+1):
        nx,ny=x0+(x-x0)*i/steps,y0+(y-y0)*i/steps
        rel(nx-at[0],ny-at[1]); at[0],at[1]=nx,ny; time.sleep(pause)
def button(down,code=272): call(s,I,'NotifyPointerButton',GLib.Variant('(ib)',(code,down)))
def key(code,down): call(s,I,'NotifyKeyboardKeycode',GLib.Variant('(ub)',(code,down)))
def click(code=272):
    button(True,code); time.sleep(0.08); button(False,code)
for _ in range(3): rel(-5000,-5000); time.sleep(0.05)
at[:]=[0,0]
