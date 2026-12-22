// const template = '<div><h1 v-if="ok">Vue Template</h1></div>'
const template = '<div><p>Vue</p><p>Template</p></div>'
// h('div', [
//   h('p', 'vue'),
//   h('p', 'Template')
// ])

// console.log(templateAST.template);
// console.log(jsAST);
// console.log(code);



/**
 * token化template模版
/** @type {*} */
const State = {
  initial: 1,
  tagOpen: 2,
  tagName: 3,
  text: 4,
  tagEnd: 5,
  tagEndName: 6
}

interface TagTokensItem {
  type: 'tag' | 'tagEnd';
  name: string
}
interface TextTokensItem {
  type: 'text';
  content: string;
}
type TokensItem = TagTokensItem | TextTokensItem

/**
 *
 *
 * @param {string} str
 */
function isAlpha(char: string) {
  return char >= 'a' && char <= 'z' || char >= 'A' && char <= 'Z' || char >= '1' && char <= '9' || char === ' '
}
/**
 * 将带编译的字符串模版，token化
 * @param str 
 */
function tokenize(str: string) {
  let currentState = State.initial
  const chars = []
  const tokens: TokensItem[] = []

  while (str) {
    const char = str[0]
    // console.log('char', char);
    switch (currentState) {
      // 1.初始节点
      case State.initial:
        if (isAlpha(char)) {
          currentState = State.text
          chars.push(char)
          str = str.slice(1)
        } else if (char === '<') {
          currentState = State.tagOpen
          str = str.slice(1)
        } else {
          console.log('未识别流程字符1', char);
          str = str.slice(1)
        }

        break
      // 2.标签开始节点
      case State.tagOpen:
        if (isAlpha(char)) {
          currentState = State.tagName
          chars.push(char)
          str = str.slice(1)
        } else if (char === '/') {
          currentState = State.tagEnd
          str = str.slice(1)
        } else {
          console.log('未识别流程字符2', char);
          str = str.slice(1)
        }
        break
      // 3.标签开始名称节点
      case State.tagName:
        if (isAlpha(char)) {
          chars.push(char)
          str = str.slice(1)
        } else if (char === '>') {
          currentState = State.initial
          tokens.push({
            type: 'tag',
            name: chars.join('')
          })
          chars.length = 0
          str = str.slice(1)
        } else {
          console.log('未识别流程字符3', char);
          str = str.slice(1)
        }
        break
      // 4.文本节点
      case State.text:
        if (isAlpha(char)) {
          chars.push(char)
          str = str.slice(1)
        } else if (char === '<') {
          currentState = State.tagOpen
          tokens.push({
            type: 'text',
            content: chars.join('')
          })
          chars.length = 0
          str = str.slice(1)
        } else {
          console.log('未识别流程字符4', char);
          str = str.slice(1)
        }
        break
      // 5.标签结束节点
      case State.tagEnd:
        if (isAlpha(char)) {
          currentState = State.tagEndName
          chars.push(char)
          str = str.slice(1)
        } else {
          console.log('未识别流程字符5', char);
          str = str.slice(1)
        }
        break
      // 6.标签结束名称节点
      case State.tagEndName:
        if (isAlpha(char)) {
          chars.push(char)
          str = str.slice(1)
        } else if (char === '>') {
          currentState = State.initial
          tokens.push({
            type: 'tagEnd',
            name: chars.join('')
          })
          chars.length = 0
          str = str.slice(1)
        } else {
          console.log('未识别流程字符6', char);
          str = str.slice(1)
        }
        break
    }
  }

  return tokens
}

// const tokenizedTemplate = tokenize(template)
// console.log('tokenizedTemplate', template, ' => ', tokenizedTemplate);
export interface RootJsNode {
  type: 'FunctionDecl',
  id: {
    type: 'Identifier',
    name: 'render', // name 用来存储标识符的名称，在这里它就是渲染函数的名称 render
  },
  params: [], // 参数，目前渲染函数还不需要参数，所以这里是一个空数组
  // 渲染函数的函数体只有一个语句，即 return 语句
  body: [
    {
      type: 'ReturnStatement',
      return: CallExpression
    }
  ]
}
export interface JsNode {
  jsNode?: StringLiteral | CallExpression | RootJsNode
}
export interface RootTemplateASTItem extends JsNode {
  type: "Root";
  children?: TemplateASTItem[];
  jsNode?: RootJsNode
}
export interface ElementTemplateASTItem {
  type: "Element";
  tag: string;
  children?: TemplateASTItem[];
  jsNode?: CallExpression
}
export interface TextTemplateASTItem {
  type: "Text";
  content: string;
  children?: TemplateASTItem[];
  jsNode?: StringLiteral
}

type TemplateASTItem = RootTemplateASTItem | ElementTemplateASTItem | TextTemplateASTItem
export function parse(template: string) {
  const tokens = tokenize(template)
  // 存储最终的template AST树
  const root: RootTemplateASTItem = { type: 'Root', children: [] }
  // 存储tag标签的当前执行栈信息（确定嵌套关系）
  const elementStack: TemplateASTItem[] = [root]

  while (tokens.length) {
    const token = tokens.shift()!
    const parent = elementStack[elementStack.length - 1]
    if (!parent.children) {
      parent.children = []
    }

    switch (token.type) {
      case 'tag':
        const element = {
          type: 'Element',
          tag: token.name
        } as const
        parent.children.push(element)
        elementStack.push(element)
        break
      case 'text':
        parent.children.push({
          type: "Text",
          content: token.content
        })
        break
      case 'tagEnd':
        elementStack.pop()
        break
    }
  }
  return root
}

// template模版转成template AST
const templateAST = parse(template)
// console.log('templateAST', templateAST);

function dump(ast: TemplateASTItem, depth: number = 0) {
  const currentNode = ast
  const currentType = currentNode.type
  const desc = currentType === 'Root' ? '' :
    currentType === 'Element' ? currentNode.tag : currentNode.content
  console.log(('-').repeat(depth) + currentType, desc);

  const child = currentNode.children
  if (child && child.length) {
    child.forEach(n => dump(n, depth + 2))
  }
}

/**
 * 转换处理模版ast
 * @param ast 
 * @param context 
 */
type fn = (...args: any[]) => any
interface TraverseNodeItem {
  nodeTransforms: ((ast: TemplateASTItem, content?: TraverseNodeItem) => void | fn)[];
  replaceNode: (ast: TemplateASTItem, content?: TraverseNodeItem) => void;
  removeNode: () => void;
  currentNode: TemplateASTItem | null;
  childrenIndex: number;
  parent: TemplateASTItem | null;
}
function traverseNode(ast: TemplateASTItem, context: TraverseNodeItem) {
  const { nodeTransforms } = context
  context.currentNode = ast
  // 子节点深度遍历结束后，待执行的回调
  const exitFns: fn[] = []
  for (let i = 0; i < nodeTransforms.length; i++) {
    const fn = nodeTransforms[i](context.currentNode, context)
    if (fn) {
      exitFns.push(fn)
    }
    if (!context.currentNode) { return }
  }

  const child = context.currentNode.children

  if (child && child.length) {
    for (let i = 0; i < child.length; i++) {
      context.parent = context.currentNode
      context.childrenIndex = i
      traverseNode(child[i], context)
    }
  }

  let i = exitFns.length
  while (i--) {
    exitFns[i]()
  }
  exitFns.length = 0
}

/**
 *  模版AST下Root节点 增加js AST
 * @param node 
 * @param context 
 */
interface JsAST {
  type: 'FunctionDecl',
  id: {
    type: 'Identifier',
    name: 'render', // name 用来存储标识符的名称，在这里它就是渲染函数的名称 render
  },
  params: [], // 参数，目前渲染函数还不需要参数，所以这里是一个空数组
  // 渲染函数的函数体只有一个语句，即 return 语句
  body: [
    {
      type: 'ReturnStatement',
      return: CallExpression
    }
  ]
}
function transformRoot(node: TemplateASTItem, context?: TraverseNodeItem) {
  return () => {
    if (node.type !== 'Root') {
      return
    }
    const vnodeJSAST = node.children![0].jsNode as CallExpression

    node.jsNode = {
      type: 'FunctionDecl',
      id: {
        type: 'Identifier',
        name: 'render', // name 用来存储标识符的名称，在这里它就是渲染函数的名称 render
      },
      params: [], // 参数，目前渲染函数还不需要参数，所以这里是一个空数组
      // 渲染函数的函数体只有一个语句，即 return 语句
      body: [
        {
          type: 'ReturnStatement',
          return: vnodeJSAST
        }
      ]
    }
  }
}
/**
 * 模版AST下Element节点 增加js AST
 * @param node 
 */
function transformElement(node: TemplateASTItem, context?: TraverseNodeItem) {
  return () => {
    if (node.type !== 'Element') {
      return
    }

    const callExp = createCallExpression('h', [
      createStringLiteral(node.tag)
    ])

    node.children?.length === 1 ? callExp.arguments.push(node.children[0].jsNode as CallExpressionArgumentsItem) :
      callExp.arguments.push(createArrayExpression(node.children!.map(n => (n.jsNode as CallExpression))))

    node.jsNode = callExp
  }
}
// 测试的元素节点转换
// function transformElement(node: TemplateASTItem, context?: TraverseNodeItem) {
//   // console.log('--transformElement 进入执行阶段');

//   if (node.type === 'Element' && node.tag === 'p') {
//     node.tag = 'h1'
//   }
//   // return () => console.log('----transformElement 进入退出阶段');
//   // console.log(node, context.parent, context.currentNode, context.childrenIndex);
// }

/**
 * 模版AST下Text节点增加js AST
 * @param node 
 */
function transformText(node: TemplateASTItem, context?: TraverseNodeItem) {
  if (node.type !== 'Text') {
    return
  }
  node.jsNode = createStringLiteral(node.content)
}
// 测试的文字节点转换
// function transformText(node: TemplateASTItem, context?: TraverseNodeItem) {
//   // console.log('--transformText 进入执行阶段');
//   if (node.type === 'Text') {
//     // // 1.将文字重复两次
//     // node.content = (node.content).repeat(2)

//     // // 2. 将文字节点替换
//     // context?.replaceNode({
//     //   type: "Element",
//     //   tag: 'span'
//     // })

//     // 3. 将文字节点删除
//     context?.removeNode()
//   }
//   // return () => console.log('----transformText 进入退出阶段');
// }

function transform(ast: TemplateASTItem) {
  const currentNode = ast
  const context: TraverseNodeItem = {
    currentNode: null,
    parent: null,
    childrenIndex: 0,
    nodeTransforms: [
      transformRoot,
      transformElement,
      transformText
    ],
    replaceNode(node) {
      context!.parent!.children[context!.childrenIndex] = node
      context!.currentNode = node
    },
    removeNode() {
      if (context.parent) {
        context.parent.children?.splice(context.childrenIndex, 1)
        context!.currentNode = null
      }
    }
  }
  traverseNode(currentNode, context)
}

// console.log('-----------转换前-----------')
// dump(templateAST)

// transform(templateAST)
// const jsAST = templateAST.jsNode
// console.log('-----------转换后-----------')
// dump(templateAST)
// console.log('templateAST=>', jsAST);


/**
 * template AST 转换成 js AST
 */
interface Identifier {
  type: "Identifier";
  name: string
}
function createIdentifier(name: string): Identifier {
  return {
    type: 'Identifier',
    name
  }
}

interface StringLiteral {
  type: "StringLiteral";
  value: string
}
function createStringLiteral(value: string): StringLiteral {
  return {
    type: 'StringLiteral',
    value
  }
}

type CallExpressionArgumentsItem = StringLiteral | ArrayExpression
interface CallExpression {
  type: "CallExpression";
  callee: Identifier,
  arguments: CallExpressionArgumentsItem[]
}
function createCallExpression(name: string, args: any[]): CallExpression {
  return {
    type: "CallExpression",
    callee: createIdentifier(name),
    arguments: args
  }
}

interface ArrayExpression {
  type: "ArrayExpression";
  elements: CallExpression[]
}
interface ReturnStatement {
  type: "ReturnStatement";
  return: CallExpression
}
function createArrayExpression(elements: CallExpression[]): ArrayExpression {
  return {
    type: "ArrayExpression",
    elements
  }
}

/**
 * js AST => 代码
 */
interface CodegenContext {
  code: string
  currentIndent: number
  push(val: string): void
  newLine(): void
  indent(): void
  deIndent(): void
}

function generate(node: JsAST) {
  const context: CodegenContext = {
    code: '',
    push(val: string) {
      context.code += val
    },
    currentIndent: 0,
    newLine() {
      context.code += '\n' + `  `.repeat(context.currentIndent)
    },
    // 缩进
    indent() {
      context.currentIndent++
      context.newLine()
    },
    // 取消缩进
    deIndent() {
      context.currentIndent--
      context.newLine()
    }
  }
  genNode(node, context)
  return context.code

}

type GenNode = JsAST | StringLiteral | ArrayExpression | CallExpression | ReturnStatement
function genNode(node: GenNode, context: CodegenContext) {
  switch (node.type) {
    case 'FunctionDecl':
      genFunctionDecl(node, context)
      break;
    case 'StringLiteral':
      genStringLiteral(node, context)
      break;
    case 'ArrayExpression':
      genArrayExpression(node, context)
      break;
    case 'CallExpression':
      genCallExpression(node, context)
      break;
    case 'ReturnStatement':
      genReturnStatement(node, context)
      break;
  }
}

function genNodeList(nodes: any[], context: CodegenContext) {
  const { push, indent, deIndent } = context
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]
    genNode(node, context)
    if (i < nodes.length - 1) {
      push(', ')
    }
  }
}
function genFunctionDecl(node: JsAST, context: CodegenContext) {
  const { push, indent, deIndent } = context
  push(`function ${node.id.name}(`)
  genNodeList(node.params, context)
  push(') {')
  indent()
  genNodeList(node.body, context)
  deIndent()
  push('}')
}
function genStringLiteral(node: StringLiteral, context: CodegenContext) {
  const { push } = context
  push(`'${node.value}'`)
}
function genArrayExpression(node: ArrayExpression, context: CodegenContext) {
  const { push, indent, deIndent } = context
  push('[')
  indent()
  genNodeList(node.elements, context)
  deIndent()
  push(']')
}
function genCallExpression(node: CallExpression, context: CodegenContext) {
  const { push } = context
  push(`${node.callee.name}(`)
  genNodeList(node.arguments, context)
  push(')')

}
function genReturnStatement(node: ReturnStatement, context: CodegenContext) {
  const { push } = context
  push('return ')
  genNode(node.return, context)
}



/**
 * 模版编译器
 * @param template 待编译模版字符串
 */
function compiler(template: string) {
  // template => template AST
  const templateAST = parse(template)
  // template AST => js AST
  transform(templateAST)
  const jsAST = templateAST.jsNode!
  //  js AST => code
  return generate(jsAST)
}
const code = compiler(template)
console.log('code=>\n', code);

/**
const FunctionDeclNode = {
  type: 'FunctionDecl', // 代表该节点是函数声明
  // 函数的名称是一个标识符，标识符本身也是一个节点
  id: {
    type: 'Identifier',
    name: 'render', // name 用来存储标识符的名称，在这里它就是渲染函数的名称 render
  },
  params: [], // 参数，目前渲染函数还不需要参数，所以这里是一个空数组
  // 渲染函数的函数体只有一个语句，即 return 语句
  body: [
    {
      type: 'ReturnStatement',
      // 最外层的 h 函数调用
      return: {
        type: 'CallExpression',
        callee: { type: 'Identifier', name: 'h' },
        arguments: [
          // 第一个参数是字符串字面量 'div'
          {
            type: 'StringLiteral',
            value: 'div',
          },
          // 第二个参数是一个数组
          {
            type: 'ArrayExpression',
            elements: [
              // 数组的第一个元素是 h 函数的调用
              {
                type: 'CallExpression',
                callee: { type: 'Identifier', name: 'h' },
                arguments: [
                  // 该 h 函数调用的第一个参数是字符串字面量
                  { type: 'StringLiteral', value: 'p' },
                  // 第二个参数也是一个字符串字面量
                  { type: 'StringLiteral', value: 'Vue' },
                ],
              },
              // 数组的第二个元素也是 h 函数的调用
              {
                type: 'CallExpression',
                callee: { type: 'Identifier', name: 'h' },
                arguments: [
                  // 该 h 函数调用的第一个参数是字符串字面量
                  { type: 'StringLiteral', value: 'p' },
                  // 第二个参数也是一个字符串字面量
                  { type: 'StringLiteral', value: 'Template' },
                ],
              },
            ],
          },
        ],
      },
    },
  ],
};
  */


/**
 * 编译优化
 */
// 1.block
// 动态节点栈
const dynamicChildrenStack: any[] = []
// 当前动态节点集合
let currentDynamicChildren: any[] | null = null
function openBlock() {
  dynamicChildrenStack.push(currentDynamicChildren = [])
}
function closeBlock() {
  currentDynamicChildren = dynamicChildrenStack.pop()
}

function createVNode(tag: string, props: any, children: any, flags?: number) {
  const key = props && props.key
  props && delete props.key

  const vnode = {
    tag,
    props,
    key,
    children,
    patchFlag: flags
  }

  if (typeof flags !== 'undefined' && currentDynamicChildren) {
    currentDynamicChildren.push(vnode)
  }

  return vnode
}

function render() {
  return (openBlock(), createBlock('div', null, [
    createVNode('p', { class: 'foo' }, null, 1/*patch flag */),
    createVNode('p', { class: 'bar' }, null)
  ]))
}
console.log('render()', render());


function createBlock(tag: string, props: any, children: any) {
  const block = createVNode(tag, props, children)
  block.dynamicChildren = currentDynamicChildren

  closeBlock()

  return block
}