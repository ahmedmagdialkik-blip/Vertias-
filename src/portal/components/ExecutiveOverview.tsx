import {useEffect,useState} from 'react';
import {ArrowRight,Check} from 'lucide-react';
import type {PortalTabId} from '../../utils/managementLogic';
import '../overview.css';

interface Props{
  me:any;
  sb:any;
  onNavigate:(id:PortalTabId)=>void;
}

interface Data{
  rosterTotal:number;
  registered:number;
  awaitingApproval:number;
  withHeads:number;
  readyForDecision:number;
  accepted:number;
  rejected:number;
}

const plural=(n:number,one:string,many:string)=>`${n} ${n===1?one:many}`;

function ago(iso:string){
  const s=Math.max(0,(Date.now()-new Date(iso).getTime())/1000);
  if(s<60)return 'just now';
  const m=Math.floor(s/60);
  if(m<60)return `${m}m ago`;
  const h=Math.floor(m/60);
  if(h<24)return `${h}h ago`;
  const d=Math.floor(h/24);
  if(d<7)return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-GB',{day:'numeric',month:'short'});
}

function describeAction(action:unknown){
  const text=String(action||'Change').replace(/[_-]+/g,' ').trim();
  return text.charAt(0).toUpperCase()+text.slice(1);
}

export function ExecutiveOverview({me,sb,onNavigate}:Props){
  const [data,setData]=useState<Data|null>(null);
  const [recent,setRecent]=useState<any[]>([]);
  const [loadError,setLoadError]=useState(false);

  useEffect(()=>{
    let live=true;
    (async()=>{
      try{
        const [apps,roster,profiles,logs]=await Promise.all([
          sb.from('applications').select('id,status,recommendation'),
          sb.from('roster').select('id',{count:'exact',head:true}),
          sb.from('profiles').select('id,active'),
          sb.from('audit_log').select('*').order('created_at',{ascending:false}).limit(8)
        ]);
        if(!live)return;
        if(apps.error||roster.error||profiles.error)setLoadError(true);
        const a:any[]=apps.data||[];
        const p:any[]=profiles.data||[];
        const pending=a.filter(x=>x.status==='pending');
        const ready=pending.filter(x=>x.recommendation!=null).length;
        setData({
          rosterTotal:roster.count||0,
          registered:p.length,
          awaitingApproval:p.filter(x=>x.active===false).length,
          withHeads:pending.length-ready,
          readyForDecision:ready,
          accepted:a.filter(x=>x.status==='accepted').length,
          rejected:a.filter(x=>x.status==='rejected').length
        });
        setRecent(logs.data||[]);
      }catch{
        if(live)setLoadError(true);
      }
    })();
    return()=>{live=false};
  },[sb]);

  const now=new Date();
  const hour=now.getHours();
  const greeting=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
  const first=(me?.full_name||'').trim().split(/\s+/)[0]||'there';
  const today=now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});

  const d=data;
  const actionable=d?d.awaitingApproval+d.readyForDecision:0;

  const todo:{tab:PortalTabId;count:number;title:string;hint:string;cta:string;soft?:boolean}[]=[];
  if(d&&d.awaitingApproval>0)todo.push({
    tab:'accounts',
    count:d.awaitingApproval,
    title:`${plural(d.awaitingApproval,'account','accounts')} waiting for approval`,
    hint:'These people have signed up but cannot enter the portal until you activate them.',
    cta:'Review accounts'
  });
  if(d&&d.readyForDecision>0)todo.push({
    tab:'applications',
    count:d.readyForDecision,
    title:`${plural(d.readyForDecision,'application','applications')} ready for a final decision`,
    hint:'A department head has already given a recommendation.',
    cta:'Decide'
  });
  if(d&&d.withHeads>0)todo.push({
    tab:'applications',
    count:d.withHeads,
    title:`${plural(d.withHeads,'application','applications')} with department heads`,
    hint:'No action needed from you yet.',
    cta:'View',
    soft:true
  });

  let headline='Checking what needs you…';
  let sub='';
  if(d){
    if(actionable>0){
      headline=actionable===1?'One thing needs you':`${actionable} things need you`;
      sub='These are waiting on an admin decision.';
    }else if(d.withHeads>0){
      headline='Nothing needs you right now';
      sub='Applications are still with department heads. They will show up here once they are ready for a final decision.';
    }else{
      headline='You are all caught up';
      sub='No accounts to approve and no applications waiting. New items will appear here.';
    }
  }

  const notRegistered=d?Math.max(d.rosterTotal-d.registered,0):0;
  const pct=d&&d.rosterTotal>0?Math.min(100,Math.round((d.registered/d.rosterTotal)*100)):0;

  const segments=d?[
    {key:'heads',label:'With department heads',n:d.withHeads},
    {key:'ready',label:'Ready for decision',n:d.readyForDecision},
    {key:'accepted',label:'Accepted',n:d.accepted},
    {key:'rejected',label:'Declined',n:d.rejected}
  ]:[];
  const totalApps=segments.reduce((sum,s)=>sum+s.n,0);

  return <div className="ov">
    <header className="ov-head">
      <p className="ov-date">{today}</p>
      <h1 className="ov-title">{greeting}, {first}</h1>
    </header>

    {loadError&&<p className="ov-warn" role="alert">Some numbers could not be loaded, so what you see below may be incomplete.</p>}

    <div className="ov-top">
      <section className="ov-hero" aria-live="polite">
        <div className="ov-hero-icon" aria-hidden="true">{d&&actionable===0?<Check size={18}/>:<span>{d?actionable:'…'}</span>}</div>
        <h2 className="ov-hero-title">{headline}</h2>
        {sub&&<p className="ov-hero-sub">{sub}</p>}
        {todo.length>0&&<ul className="ov-todo">
          {todo.map(item=><li key={item.title}>
            <span className={'ov-count'+(item.soft?' soft':'')}>{item.count}</span>
            <div className="ov-todo-copy"><strong>{item.title}</strong><span>{item.hint}</span></div>
            <button type="button" className={'ov-btn'+(item.soft?' ghost':'')} onClick={()=>onNavigate(item.tab)}>{item.cta}<ArrowRight size={15}/></button>
          </li>)}
        </ul>}
      </section>

      <section className="ov-card ov-reg">
        <h2 className="ov-card-title">Team sign-ups</h2>
        {d&&d.rosterTotal===0?<>
          <p className="ov-muted">No one is on the roster yet. Add your team and their accounts will be tracked here.</p>
          <button type="button" className="ov-link" onClick={()=>onNavigate('roster')}>Open roster<ArrowRight size={14}/></button>
        </>:<>
          <div className="ov-reg-num"><span>{d?d.registered:'–'}</span><small>of {d?d.rosterTotal:'–'} have an account</small></div>
          <div className="ov-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Roster members with an account"><i style={{width:pct+'%'}}/></div>
          <p className="ov-muted">{!d?'':notRegistered===0?'Everyone on the roster has created an account.':notRegistered===1?'1 person still needs to create an account.':`${notRegistered} people still need to create an account.`}</p>
          <button type="button" className="ov-link" onClick={()=>onNavigate('roster')}>See who is missing<ArrowRight size={14}/></button>
        </>}
      </section>
    </div>

    <section className="ov-card">
      <div className="ov-card-head">
        <div>
          <h2 className="ov-card-title">Applications</h2>
          <p className="ov-muted">{d?(totalApps===0?'Nothing received yet.':`${plural(totalApps,'application','applications')} received so far.`):'Loading…'}</p>
        </div>
        <button type="button" className="ov-link" onClick={()=>onNavigate('applications')}>Open applications<ArrowRight size={14}/></button>
      </div>
      {d&&totalApps===0?<p className="ov-empty">Once applications start coming in, you will see them move from department review to a final decision here.</p>:<>
        <div className="ov-pipe" aria-hidden="true">
          {segments.filter(s=>s.n>0).map(s=><i key={s.key} className={'seg-'+s.key} style={{flexGrow:s.n}}/>)}
        </div>
        <dl className="ov-legend">
          {segments.map(s=><div key={s.key}><dt><span className={'dot seg-'+s.key}/>{s.label}</dt><dd>{d?s.n:'–'}</dd></div>)}
        </dl>
      </>}
    </section>

    <section className="ov-card">
      <div className="ov-card-head">
        <h2 className="ov-card-title">Recent activity</h2>
        {recent.length>0&&<button type="button" className="ov-link" onClick={()=>onNavigate('audit_log')}>Full audit log<ArrowRight size={14}/></button>}
      </div>
      {recent.length>0?<ul className="ov-feed">
        {recent.map(x=><li key={x.id}><span>{describeAction(x.action)}</span><time dateTime={x.created_at} title={new Date(x.created_at).toLocaleString()}>{ago(x.created_at)}</time></li>)}
      </ul>:<p className="ov-empty">Nothing yet. Approvals, roster edits and content changes will be listed here as they happen.</p>}
    </section>
  </div>;
}
