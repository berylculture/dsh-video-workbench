import numpy as np, pathlib
from scipy.io import wavfile
SR=48000
def read(p):
    sr,x=wavfile.read(p)
    if x.ndim==1: x=np.stack([x,x],axis=1)
    if x.dtype==np.int16: x=x.astype(np.float32)/32768.0
    return x
def write(p,x):
    wavfile.write(p,SR,(np.clip(x,-1,1)*32767).astype(np.int16))
v=read('audio/voice_eq.wav'); m=read('audio/music_full.wav'); s=read('audio/sfx.wav')
N=min(len(v),len(m),len(s))
v=v[:N]; m=m[:N]; s=s[:N]
# keep the bed clearly under the voice; light SFX
mix=v + m*0.80 + s*0.80
write('audio/mix_premaster.wav',mix)
print('premiere peak',20*np.log10(np.max(np.abs(mix))+1e-12))
