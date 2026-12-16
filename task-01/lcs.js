let a=process.argv.slice(2),s=a[0]||'',r='';
for(let n=s.length;n>0&&!r;n--)
for(let i=0;i<=s.length-n;i++){
let t=s.slice(i,i+n);
if(a.every(x=>x.includes(t))){r=t;break}
}
console.log(r);
