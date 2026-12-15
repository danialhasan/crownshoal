import {newGame,defaults,army,dist,sight,targets,range,scoutContacts,atCoordinate,capacity,maxHp,canSee} from '../release/src/rules.ts'
import {archway} from './unitBoard.ts'
import {defaultAtlas} from '../release/src/atlas.ts'
import {ownSight} from '../release/src/airCover.ts'
export function fixture(buildUp=false,seed=274){
 const settings={...defaults,atlas:defaultAtlas,mode:'conquest',size:'vast',strongholds:true,terrain:'inland',era:'works',trial:{roster:true,buildUp,campaign:true,contacts:true,priority:true},fairOrders:true,logistics:true}
 const seats=[{id:0,name:'Cedar',house:0,bot:false},{id:1,name:'Azure',house:1,bot:true}]
 const g=newGame(seats,settings,seed)
 archway(g)
 delete g.settings.trial
 g.settings.roster=true
 return g
}
export const token=(g,k,p=0)=>army(g,p).find(u=>u.kind===k)
