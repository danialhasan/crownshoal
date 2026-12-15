import {domain} from './engine.js'

// The two silhouettes also differ in monochrome. The navy outline separates
// the light pixels from surf, ice, pale sails and bright team colors.
const symbols={
 air:[
  '###.......###',
  '#CC###.###CC#',
  '#CCC#####CCC#',
  '##WWW###WWW##',
  '.##CCWWWCC##.',
  '..##CCCCC##..',
  '...##CCC##...',
  '....##C##....',
  '.....###.....'
 ],
 space:[
  '.....###.....',
  '.....#C#.....',
  '....##C##....',
  '....#CWC#....',
  '..###CWC###..',
  '###CCWWWCC###',
  '#CCCWWWWWCCC#',
  '###CCWWWCC###',
  '..###CWC###..',
  '....#CWC#....',
  '....##C##....',
  '.....#C#.....',
  '.....###.....'
 ]
}
const badges=new Map()
function badge(kind){
 if(badges.has(kind))return badges.get(kind)
 const art=document.createElement('canvas'),rows=symbols[kind]
 art.width=13;art.height=rows.length
 const pen=art.getContext('2d')
 const colors={'#':'#091a3b',C:kind==='air'?'#39fbff':'#b75aff',W:kind==='air'?'#d1ffff':'#edc6ff'}
 rows.forEach((row,y)=>{
  for(let x=0;x<row.length;x++){
   const hue=colors[row[x]]
   if(hue){pen.fillStyle=hue;pen.fillRect(x,y,1,1)}
  }
 })
 badges.set(kind,art)
 return art
}

// Called only after the renderer has checked that the unit is identified.
// At atlas zoom the single inspected craft keeps its mark, not whole groups.
export function domainMark(c,u,x,y,z,selected,solo){
 if(z<26&&!solo)return
 const kind=domain(u)
 if(kind!=='air'&&kind!=='space')return
 const art=badge(kind)
 const width=Math.min(selected?23:19,Math.max(selected&&z>=32 ? 15 : 13,Math.round(z*(selected ? .35 : .29))|1))
 const height=Math.round(width*art.height/13)
 const dx=Math.max(u.refit?12+width/2:10,z*.34)
 const dy=z<26?0:z*.30
 c.drawImage(art,Math.round(x+dx-width/2),Math.round(y-dy-height/2),width,height)
}
