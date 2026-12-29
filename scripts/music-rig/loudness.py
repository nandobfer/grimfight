import re
import subprocess
import imageio_ffmpeg

def measure(fn):
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    log=subprocess.run([ff,'-hide_banner','-nostats','-i',str(fn),'-af','ebur128=peak=true:framelog=verbose','-f','null','-'],capture_output=True,text=True,check=True).stderr
    v=log.split('Summary:')[-1]
    return tuple(float(re.search(tag+r':\s+(-?\d+\.?\d*)',v)[1]) for tag in ('I','LRA','Peak'))
