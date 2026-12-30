import json, numpy as np, rasterio
from pathlib import Path
from scipy.ndimage import map_coordinates, gaussian_filter1d
raw=Path(__file__).parent/'raw'
c=np.array(json.load(open(raw/'route.json'))['routes'][0]['geometry']['coordinates'])
with rasterio.open(raw/'dem.tif') as d:
    print(d.shape,d.transform,d.dtypes); z=d.read(1); inv=~d.transform
kx=109490;ky=110600
s=np.r_[0,np.cumsum(np.hypot(np.diff(c[:,0])*kx,np.diff(c[:,1])*ky))]
t=np.arange(0,s[-1],10); lon=np.interp(t,s,c[:,0]); lat=np.interp(t,s,c[:,1])
col,row=inv*(lon,lat); h=map_coordinates(z,[row-.5,col-.5],order=1)
print('elev every 2km',[int(x) for x in h[::200]],'max',h.max(),'at km',h.argmax()/100)
for sg in(0,4,6,10,15):
    q=gaussian_filter1d(h,sg) if sg else h; g=np.abs(np.diff(q))/10*100
    print('sigma m',sg*10,'grade p50/95/99/max',np.round(np.percentile(g,[50,95,99,100]),1))
