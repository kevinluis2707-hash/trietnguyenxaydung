// Each example screens one published dimension. The topic index links to its source.
const examples=[
 [7,'Standard R1 outside hillside and coastal areas','Eligible lot area (sq ft)','Residential floor area example','Lot × 0.45',a=>a*0.45],
 [10,'Detached single-story storage shed only','Projected roof (sq ft)','Roof comparison','Up to 120 sq ft',a=>a<=120?'Within roof threshold':'Above roof threshold'],
 [10,'Front fence only','Front fence height (ft)','Height comparison','Up to 3 ft',a=>a<=3?'Within height threshold':'Above height threshold'],
 [8,'Detached second dwelling only','Proposed area (sq ft)','Size comparison','1,500 sq ft cap · parking review above 1,000',a=>a>1500?'Above size threshold':a>1000?'Additional parking indicated':'Check primary-home parking'],
 [6,'Duplex, two-unit or three-unit use only','Eligible lot area (sq ft)','Building coverage example','Lot × 40% · check 45% impervious limit separately',a=>a*.4],
 [6,'R-7.5(A) residential structures only','Eligible lot area (sq ft)','Covered area example','Lot × 45% including above-ground parking',a=>a*.45],
 [8,'Eligible ADU outside T3-R, with existing single-family home','Lot area (sq ft)','ADU size ceiling','Smaller of 800 sq ft and 10% of lot · minimum 275',a=>a<2750?'Below the stated minimum':Math.min(800,a/10)],
 [11,'2026 residential base fee for one or two units','Higher of ICC valuation and contract price ($)','Base building fee only','$66.24 for first $1,000 + $4.41 per additional $1,000 or fraction',a=>'$'+((6624+441*(Math.ceil(a/1000)-1))/100).toFixed(2)],
 [6,'NR, non-stacked example','Lot area excluding critical areas (sq ft)','Covered area example','Eligible area × 50%',a=>a*.5],
 [8,'Standard ADU excluding basement exceptions','Qualifying main-home living area (sq ft)','ADU size ceiling','Smaller of 800 sq ft and 75% of living area',a=>Math.min(800,a*.75)]
]
function estimate(i,value){
 if(!Number.isFinite(value)||value<=0||value>1e10)return 'Enter a positive value within the supported range.'
 const answer=examples[i][5](value)
 return typeof answer==='number'?answer.toLocaleString('en-US',{maximumFractionDigits:4})+' sq ft':answer
}
if(typeof module!=='undefined')module.exports={estimate,examples}
