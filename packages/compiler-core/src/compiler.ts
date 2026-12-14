export function transform(templateAST: object) {
  return { templateAST }
}
export function generate(jsAST: object) {
  return { jsAST }
}

// const template = '<div><h1 v-if="ok">Vue Template</h1></div>'
const template = '<div><p>Vue</p><p>Template</p></div>'


// console.log(templateAST.template);
// console.log(jsAST);
// console.log(code);



/**
 * token化template模版
 */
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

export interface RootTemplateASTItem {
  type: "Root";
  children?: TemplateASTItem[];
}
export interface ElementTemplateASTItem {
  type: "Element";
  tag: string;
  children?: TemplateASTItem[];
}
export interface TextTemplateASTItem {
  type: "Text";
  content: string;
  children?: TemplateASTItem[];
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
console.log('templateAST', templateAST);

// const jsAST = transform(templateAST)
// const code = generate(jsAST)                                                                                      