// Only mathematical tokens can cross from a question to the formula editor.
window.StudyFormula = {
  extract(text){
    let expr=text.trim().toLowerCase().replace(/²/g,'^2').replace(/³/g,'^3').replace(/−/g,'-').replace(/×/g,'*').replace(/÷/g,'/');
    const match=expr.match(/(?:f\(x\)|y)\s*=\s*([^，。；？,;?\n]+)/);
    if(match)expr=match[1].trim();
    if(expr.length>150||!expr.includes('x')||/\s/.test(expr.replace(/\s*([+*/^()\-])\s*/g,'$1')))return '';
    expr=expr.replace(/\s/g,'');
    const tokens=expr.match(/(?:sin|cos|tan|exp|ln|log|sqrt|abs)(?=\()|pi|x|e|\d+(?:\.\d+)?|[+*/^()\-]/g);
    if(!tokens||tokens.join('')!==expr||/[*/^+\-]$|[*/^]{2}|\+\+|--|\(\)/.test(expr))return '';
    let depth=0;for(let t of tokens){if(t==='(')depth++;if(t===')'&&--depth<0)return ''}
    return depth===0?expr:'';
  }
};
