import {ResponsiveContainer,PieChart,Pie,Cell,BarChart,Bar,LineChart,Line,XAxis,YAxis,CartesianGrid,ReferenceDot,Tooltip} from 'recharts';
import './PracticeChart.css';

const palette=['#3976b9','#b16725','#397c66','#965a89','#7065b1','#a05343'];
const number=n=>n.toLocaleString('en-IN',{maximumFractionDigits:2});
export default function PracticeChart({question,focus=[]}) {
  const {chartData:c}=question, {type,data}=c;
  const pie=type==='pie',line=type==='line', series=c.yKeys||[];
  const nameKey=pie?c.nameKey:c.xKey;
  const total=pie?data.reduce((n,r)=>n+r[c.valueKey],0):0;
  const selected=i=>!focus.length||focus.includes(i);
  const Chart=line?LineChart:BarChart;
  return <section className="di-plot" aria-label={c.title} data-chart-type={type}>
    <h3>{c.title}</h3>
    {!pie&&<div className="di-series">{series.map((s,i)=><span key={s}><i style={{background:palette[i]}}/>{s}</span>)}</div>}
    <div className="di-canvas">
      <ResponsiveContainer width="100%" height="100%">
        {pie?<PieChart><Pie data={data} dataKey={c.valueKey} nameKey={nameKey} innerRadius="48%" outerRadius="89%" startAngle={90} endAngle={-270} isAnimationActive={false}>
          {data.map((r,i)=><Cell key={r[nameKey]} fill={palette[i]} opacity={selected(i)?1:.28} stroke="var(--surface)" strokeWidth={2}/>)}</Pie></PieChart>:
        <Chart data={data} margin={{top:12,right:18,bottom:8,left:0}}>
          <CartesianGrid stroke="var(--border)" vertical={false} strokeDasharray="3 4"/>
          <XAxis dataKey={nameKey} tick={{fill:'var(--text-sec)',fontSize:11}} tickLine={false} interval="preserveStartEnd"/>
          <YAxis width={46} tick={{fill:'var(--text-sec)',fontSize:11}} tickLine={false} axisLine={false} tickFormatter={n=>number(n)+(c.unit||'')}/>
          <Tooltip contentStyle={{background:'var(--surface)',color:'var(--text-main)',border:'1px solid var(--border)'}}/>
          {series.map((s,j)=>line?<Line key={s} dataKey={s} type="linear" stroke={palette[j]} strokeWidth={3} dot={{r:4}} isAnimationActive={false}/>:
            <Bar key={s} dataKey={s} stackId={c.stacked?'stack':undefined} maxBarSize={52} radius={[3,3,0,0]} isAnimationActive={false}>{data.map((r,i)=><Cell key={r[nameKey]} fill={palette[j]} opacity={selected(i)?1:.28}/>)}</Bar>)}
          {line&&focus.flatMap(i=>series.map(s=><ReferenceDot key={s+i} x={data[i][nameKey]} y={data[i][s]} r={7} fill="var(--surface)" stroke={palette[series.indexOf(s)]} strokeWidth={3}/>))}
        </Chart>}
      </ResponsiveContainer>
      {pie&&<div className="di-total"><small>Total</small><b>{number(total)}</b></div>}
    </div>
    <div className="di-readings"><table><thead><tr><th>{pie?'Category':c.xKey}</th>{(pie?['Value','Share']:series).map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>
      {data.map((r,i)=><tr key={r[nameKey]} className={focus.includes(i)?'di-focus':''}><th scope="row">{pie&&<i style={{background:palette[i]}}/>}{r[nameKey]}</th>
        {pie?<><td>{number(r[c.valueKey])}</td><td>{number(100*r[c.valueKey]/total)}%</td></>:series.map(s=><td key={s}>{number(r[s])}{c.unit}</td>)}</tr>)}
    </tbody></table></div>
  </section>;
}
