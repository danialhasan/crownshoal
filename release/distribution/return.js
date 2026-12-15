{
 const interior=document.getElementById('inside')
 const addReturn=()=>{
   const stay=interior.querySelector('[data-a="save"]')
   if(!stay||interior.querySelector('#back-to-harbor,#confirm-return'))return
   const back=document.createElement('button');back.id='back-to-harbor';back.className='blue'
   back.textContent=window.STARWAKE_SOLO?'Back to Play solo':'Return to Strongholds';back.style.cssText='width:100%;margin-top:10px'
   back.onclick=()=>{
    const question=document.createElement('div')
    question.className='list';question.id='confirm-return'
    const info=document.createElement('p');info.textContent='Unsaved Starwake turns will be lost. Choose Save copy first if you want to resume this voyage.'
    const yes=document.createElement('button');yes.className='gold';yes.textContent=window.STARWAKE_SOLO?'Return to setup':'Return to my mission';yes.onclick=()=>window.parent.postMessage('starwake:back',window.origin==='null'?'*':window.origin)
    const no=document.createElement('button');no.className='blue';no.textContent='Stay here';no.onclick=()=>question.replaceWith(back)
    question.append(info,yes,no);back.replaceWith(question)
   }
   interior.appendChild(back)
 }
 new MutationObserver(addReturn).observe(interior,{childList:true})
}
