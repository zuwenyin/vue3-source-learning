export function parse(template: string) {
  return { template }
}

const template = `
 <div>
 <h1 v-if="ok">Vue Template</h1>
 </div>777
 `

const templateAST = parse(template)

console.log(templateAST.template);
