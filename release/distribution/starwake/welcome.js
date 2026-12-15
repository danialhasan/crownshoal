// The chooser shares the harbor painting, type and sprites with the voyage menu.
export function welcome({show,img,btn,saved,feedback}){
 const choice=(action,art,title,detail,primary=false)=>btn(action,
  img(art)+'<span>'+title+(primary?'<em>Open Sea · Steam</em>':'')+'<small>'+detail+'</small></span>',
  'voyage-choice '+(primary?'gold':'blue'))
 show('Choose a voyage',
  '<div class="hero voyage-harbor"><span>Crownshoal</span><strong>Starwake</strong></div>'+
  '<div class="voyage-modes">'+
   choice('naval','ironclad','Naval only','Capture and hold towers to reach 40 points.',true)+
   choice('beacon','tower','The Last Beacon','Your first encounter spans land, sea and air.')+
   choice('new','island','Custom voyage','Set your map, fleet and starting era.')+
  '</div><div class="voyage-files">'+
   (saved?btn('resume','Resume save','pale'):'')+
   btn('load','Import mission','navy')+feedback+
   '<input type="file" id="file" accept=".json,application/json" hidden>'+
  '</div>')
 document.querySelector('.voyage-choice[data-a="naval"]')?.focus({preventScroll:true})
}
