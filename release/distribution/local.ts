export async function readBranch(code:string, revision:number, seat:number){
 const db=await saves()
 return new Promise<Game>((resolve,reject)=>{
  const tx=db.transaction('games','readonly'),req=tx.objectStore('games').get(code)
  tx.onabort=()=>reject(Error('Storage unavailable'))
  tx.oncomplete=()=>{
    const s=req.result as Save|undefined
    if(!s||s.code!==code||s.host!==seat||s.rev!==revision||!s.solo||s.game.active!==seat||s.game.winner!==null||s.game.players.some(p=>p.id!==seat&&!p.bot))return reject(Error('Select a current solo turn'))
    resolve(s.game)
  }
 })
}
