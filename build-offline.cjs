// 从开发目录生成不依赖同级资源的离线 HTML。只使用 Node 内置模块。
const fs = require('node:fs')
const path = require('node:path')
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8')
const notices = ['NOTICE.txt','Apache-2.0.txt'].map(name => read('vendor/'+name)).join('\n')
const output = path.resolve(__dirname, '..', '三维仓储中心-v1.1.0.html')
const html = read('index.html')
  .replace(/<link rel="stylesheet" href="(src\/[\w.-]+\.css)">/g, (_,file) => {
    const css = read(file)
    if (/<\/style|@import|url\(/i.test(css)) throw Error('请先内嵌样式资源 '+file)
    return '<style>\n'+css+'\n</style>'
  })
  .replace(/<script src="((?:src|vendor)\/[\w.-]+\.js)"><\/script>/g, (_,file) => {
    const js = read(file)
    if (/<\/script|<!--/i.test(js)) throw Error('脚本包含 HTML 结束标记 '+file)
    return '<script>\n'+js+'\n</script>'
  })
  .replace(/<\/body>\s*<\/html>\s*$/i, () => '<script type="text/plain" id="licenses">\n'+notices+'\n</script>\n</body></html>')
// ECharts 含用于导出图片的 HTML 字符串。只检查页面标签，跳过脚本内部的模板。
const markup = html.replace(/<script(?:\s+type="text\/plain" id="licenses")?>[\s\S]*?<\/script>/gi, '')
if (/<(?:script|img|link)\b[^>]*?\s(?:src|href)\s*=/i.test(markup)) throw Error('仍有外部依赖')
if (!html.includes(notices)) throw Error('离线文件缺少许可说明')
fs.writeFileSync(output, html, 'utf8')
console.log('已生成',output,fs.statSync(output).size,'bytes')
// 练习文件使用同一份模板，单独标明数据模式，重载后复原。
const practice=path.resolve(__dirname,'..','WareVision-1.1.0-Practice.html')
const practiceHTML=html.replace('<head>','<head>\n<meta name="warevision-mode" content="practice">').replace('<title>','<title>答辩练习 · ')
fs.writeFileSync(practice,practiceHTML,'utf8')
console.log('已生成练习版',practice)
