const fs=require('node:fs'), path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const version=read('VERSION').trim();
if(!/^P[0-9]+(?:[.][0-9]+)*$/.test(version))throw Error('Invalid VERSION');
const html=read('shell.html').replaceAll('{{release}}',version).replace(/\{\{((?:css|js)\/[\w-]+\.(?:js|css))\}\}/g,(_,file)=>read(file));
if(/\{\{(?:css|js)\//.test(html)||html.includes('sb_secret_'))throw Error('Invalid output');
if(!html.includes('<span class="trialLabel">SM LAB · '+version+'</span>')||html.includes('{{release}}'))throw Error('Login release does not match VERSION');
const prior=path.join(__dirname,'../index.html');
if(fs.existsSync(prior)&&!process.argv.includes('--check')){
 const previous=read('../index.html');
 if(previous!==html&&previous.includes('class="trialLabel">SM LAB · '+version+'<'))throw Error('Site changed. Update VERSION before publishing.');
}
new vm.Script(html.split('<script>')[1].split('</script>')[0]);
if(process.argv.includes('--check')){
 require('node:assert/strict').equal(html===read('../index.html'),true,'Regenerate index.html');
}else fs.writeFileSync(path.join(__dirname,'../index.html'),html);
