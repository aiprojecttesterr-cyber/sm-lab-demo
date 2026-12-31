const fs=require('node:fs'), path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const html=read('shell.html').replace(/\{\{((?:css|js)\/[\w-]+\.(?:js|css))\}\}/g,(_,file)=>read(file));
if(/\{\{(?:css|js)\//.test(html)||html.includes('sb_secret_'))throw Error('Invalid output');
new vm.Script(html.split('<script>')[1].split('</script>')[0]);
if(process.argv.includes('--check')){
 require('node:assert/strict').equal(html===read('../index.html'),true,'Regenerate index.html');
}else fs.writeFileSync(path.join(__dirname,'../index.html'),html);
