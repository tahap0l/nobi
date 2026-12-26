# Which slave device had the master pointer last, and where X believes the pointer to be
import ctypes as C, time, sys
X=C.CDLL('libX11.so.6'); I=C.CDLL('libXi.so.6'); X.XOpenDisplay.restype=C.c_void_p; D=C.c_void_p(X.XOpenDisplay(None)); X.XDefaultRootWindow.restype=C.c_ulong; R=X.XDefaultRootWindow(D)
class Any(C.Structure): _fields_=[('type',C.c_int),('sourceid',C.c_int)]
class Info(C.Structure): _fields_=[('deviceid',C.c_int),('name',C.c_char_p),('use',C.c_int),('attachment',C.c_int),('enabled',C.c_int),('num_classes',C.c_int),('classes',C.POINTER(C.POINTER(Any)))]
op,ev,er=C.c_int(),C.c_int(),C.c_int(); X.XQueryExtension(D,b'XInputExtension',C.byref(op),C.byref(ev),C.byref(er)); a,b=C.c_int(2),C.c_int(2); I.XIQueryVersion(D,C.byref(a),C.byref(b))
I.XIQueryDevice.restype=C.POINTER(Info); I.XIFreeDeviceInfo.argtypes=[C.c_void_p]
def devs():
    n=C.c_int(); p=I.XIQueryDevice(D,0,C.byref(n)); d={}; m=None
    for i in range(n.value):
        x=p[i]; d[x.deviceid]=x.name.decode()
        if x.use==1: m=sorted({x.classes[k].contents.sourceid for k in range(x.num_classes)})
    I.XIFreeDeviceInfo(p); return [d.get(i,i) for i in m]
def q():
    r=C.c_ulong(); c=C.c_ulong(); v=[C.c_int() for _ in range(4)]; m=C.c_uint()
    X.XQueryPointer(D,C.c_ulong(R),C.byref(r),C.byref(c),*[C.byref(i) for i in v],C.byref(m)); return (v[0].value,v[1].value,hex(c.value))
T=float(sys.argv[1]) if len(sys.argv)>1 and sys.argv[1].replace('.','').isdigit() else 12
if __name__=='__main__':
    last=None; t0=time.time()
    while time.time()-t0<T:
        now=(q(),devs())
        if now!=last: print('%.1f'%(time.time()-t0),now,flush=True); last=now
        time.sleep(.1)
