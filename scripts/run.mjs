import {spawnSync} from "node:child_process"
import {existsSync} from "node:fs"
const py=process.platform==='win32'?'.venv/Scripts/python.exe':'.venv/bin/python'
if(!existsSync(py)){console.error("Prepare .venv using README.md first.");process.exit(1)}
function run(...args){
 const r=spawnSync(py,['-m',...args],{stdio:'inherit'})
 if(r.status!==0)process.exit(r.status??1)
}
if(process.argv[2]==='test')run('pytest','api/tests','-q')
else{
 if(!existsSync('web/dist/index.html')){console.error('Run npm run build first');process.exit(1)}
 run('alembic','upgrade','head')
 run('api.app.seed','--scenario','morning')
 run('uvicorn','api.app.main:app','--host','127.0.0.1','--port','8000')
}
