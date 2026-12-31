import { execFileSync } from 'node:child_process'
import { mkdirSync, statSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { strict as assert } from 'node:assert'

function cmd(name, ...args) {
  return execFileSync(name, args, { encoding: 'utf8' }).trim()
}
const out = '.local/verification'
mkdirSync(out, { recursive: true })
for (const [name, arg] of [
  ['node', '-v'],
  ['npm', '-v'],
  ['blender', '-v'],
  ['ffmpeg', '-version'],
  ['ffprobe', '-version'],
  ['gltf-transform', '--version'],
  ['playwright', '--version'],
  ['vite', '-v'],
  ['vue-tsc', '-v'],
]) {
  console.log(cmd('which', name), cmd(name, arg).split('\n')[0])
}
console.log('中文字体', cmd('fc-match', 'sans-serif:lang=zh-cn'))
const build = cmd(process.execPath, 'tools/build-core.mjs', '--render', '--check')
console.log(build.split('\n').slice(-3).join('\n'))
assert(statSync(out + '/blender.png').size > 1000)
const movie = out + '/video.mp4'
cmd(
  'ffmpeg',
  '-loglevel',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'testsrc2=size=320x240:rate=24:duration=1',
  '-c:v',
  'libx264',
  '-pix_fmt',
  'yuv420p',
  movie,
)
cmd(
  'ffmpeg',
  '-loglevel',
  'error',
  '-y',
  '-skip_frame',
  'nokey',
  '-i',
  movie,
  '-frames:v',
  '1',
  out + '/keyframe.png',
)
const stream = JSON.parse(
  cmd(
    'ffprobe',
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'stream=codec_name,nb_frames,width,height',
    '-of',
    'json',
    movie,
  ),
).streams[0]
assert.equal(stream.codec_name, 'h264')
assert.equal(Number(stream.nb_frames), 24)
assert(statSync(out + '/keyframe.png').size > 1000)
console.log('视频编码与关键帧', stream)
console.log('Chromium', chromium.executablePath())
for (const args of [['run', 'build'], ['test'], ['run', 'test:e2e', '--', 'toolchain.spec.ts']]) {
  execFileSync('npm', args, { stdio: 'inherit' })
}
