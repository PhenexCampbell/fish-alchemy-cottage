import('../src/core/achievements.mjs').then(m=>{
  const all=m.allAchievements();
  console.log('total',all.length);
  const byGroup={};
  for(const a of all) byGroup[a.group]=(byGroup[a.group]||0)+1;
  console.log('byGroup',JSON.stringify(byGroup));
  const g={};
  for(const a of all.filter(x=>(x.scope||'global')==='global')) g[a.group]=(g[a.group]||0)+1;
  console.log('globalOnly',JSON.stringify(g));
  const cape=all.filter(x=>x.group==='南方海角');
  console.log('cape total',cape.length);
  const ct={};
  for(const a of cape) ct[a.city||'(none)']=(ct[a.city||'(none)']||0)+1;
  console.log('capeByCity',JSON.stringify(ct));
  console.log('taskSample',JSON.stringify(cape.find(x=>x.kind==='taskCity')));
  console.log('cap',m.ACHIEVEMENT_POINT_CAP);
}).catch(e=>{console.error('ERR',e);process.exit(1)});
