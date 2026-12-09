import logger from '@vue3-learn/logger'
import { reactive, effect, proxyRefs, toRefs, ref, type HtmlHTMLAttributes, render, shallowReactive, type ShallowReactive, type Reactive, shallowReadonly } from 'vue'
import { defineAsyncComponent } from './apiAsyncComponent.js';
import { KeepAlive } from './KeepAlive.js';

// function renderer(domStr: string, container: HTMLElement) {
//   container.innerHTML = domStr
// }

// const obj = ref({ foo: 1, bar: 2 })
// effect(() => {
//   logger.label('info', 'effect run', { color: '#f59607bd', text: '#f59607bd' }).
//     info('foo=>', obj.value.foo)
//   renderer(`<h1>${obj.value.foo}</h1>`, document.querySelector('#app')!)
// })

// setTimeout(() => {
//   obj.value.foo = 6688
// }, 2000);
// console.log(Vue);

export interface ComponentInstance {
  state: Reactive<Record<string, any>>;
  props: ShallowReactive<Record<string, any>>;
  attrs: ShallowReactive<Record<string, any>>;
  slots: Record<string, (...args: any[]) => VNode>;
  mounted: fn[];
  isMounted: boolean;
  subTree: null | VNode;
  __isKeepAlive?: boolean
  __activate: (vNode: VNode, container: HTMLElement, anchor?: Node | null) => void;
  __deActivate: (vNode: VNode) => void;
  keepAliveCtx: {
    move?: (vNode: VNode, parent: HTMLElement, anchor?: Node | null) => void;
    createElement?: (tag: string) => HTMLElement | any;
  } | null
}
export interface VNode {
  name?: string,
  type: string | symbol | Component | ((...args: any[]) => VNode);
  props?: Record<string, any> & {
    class?: string | Record<string, boolean> | (string | Record<string, boolean>)[]
  },
  children: string | VNode[] | Record<string, (...args: any[]) => VNode>,
  el?: HTMLElement
  key?: number | string
  component?: ComponentInstance
  keptAlive?: boolean
  shouldKeepAlive?: boolean
  keepAliveInstance?: ComponentInstance
  transition?: {
    beforeEnter: (el: HTMLElement) => void
    enter: (el: HTMLElement) => void
    leave: (el: HTMLElement, performRemove: fn) => void
  }
}
interface Container extends HTMLElement {
  _vnode?: VNode
}
interface RendererOptions {
  // 创建元素
  createElement: (tag: string) => HTMLElement | any;
  // 设置元素文字
  setElementText: (el: Container, text: string) => void
  // 在父元素指定位置插入元素
  insert: (el: HTMLElement, parent: HTMLElement, anchor?: Node | null) => void
  // 更新元素属性（prevValue 为 null 表示首次设置）
  patchProps: (el: HTMLElement & {
    _evi: Record<string,
      ((...args: any[]) => void | ((...args: any[]) => void)[])
      & { value?: any, attached?: number }>
  },
    key: string,
    prevValue: any, nextValue: any) => void,
  // 创建文字节点
  createText: (tag: string) => HTMLElement | any;
  // 设置文字节点
  setText: (el: HTMLElement, text: string) => void
  // 创建注释节点
  createComment: (tag: string) => HTMLElement | any;
  // 设置注释节点
  setComment: (el: HTMLElement, text: string) => void
}
type fn = (...args: any[]) => any

const Text = Symbol("Text") // 文本类型的vNode的type
const Comment = Symbol("Comment") // 注释类型的vNode的type
const Fragment = Symbol("Fragment") // 片段类型的vNode的type

function unmount(vNode: VNode) {
  const el = vNode.el
  // fragment卸载
  if (vNode.type === Fragment) {
    if (Array.isArray(vNode.children)) {
      vNode.children.forEach(c => unmount(c))
    }
    return
  } else if (typeof vNode.type === 'object') {
    if (vNode.shouldKeepAlive) {
      vNode.keepAliveInstance?.__deActivate(vNode)
    } else {
      unmount(vNode.component?.subTree!)
    }
  }

  const parent = el?.parentNode
  const isNeedTransition = !!vNode?.transition

  if (parent) {

    const performRemove = () => parent.removeChild(el)
    if (isNeedTransition) {
      vNode?.transition?.leave(el, performRemove)
    } else {
      performRemove()
    }
  }
}


export let currentComponentInstance: ComponentInstance | null = null
function setCurrentComponentInstance(instance: ComponentInstance | null) {
  currentComponentInstance = instance
}
/**
 * 组件 onMounted 声明周期钩子函数
 * @param fn 待执行的回调
 */
function onMounted(fn: fn) {
  if (!currentComponentInstance) {
    console.error(`onMounted 函数只能在 setup 中调用`)
  } else {
    currentComponentInstance.mounted && currentComponentInstance.mounted.push(fn)
  }
}

function createRenderer(options: RendererOptions) {
  const { createElement, setElementText, insert, patchProps, createText, setText, createComment, setComment } = options
  function render(vNode: VNode, container: Container) {
    if (vNode) {
      patch(container._vnode!, vNode, container)
    } else {
      // 没有新的vNode，但是有旧的为清空操作
      if (container._vnode) {
        unmount(container._vnode)
      }
    }
    container._vnode = vNode
  }

  /**
   * 
   * @param n1 旧的vNode
   * @param n2 新的vNode
   * @param container 待更新的容器
   */
  function patchChildren(n1: VNode, n2: VNode, container: HTMLElement) {
    // 新的子节点为【文本类型】
    if (typeof n2.children === 'string') {
      // 旧的子节点为【多节点】
      if (Array.isArray(n2.children)) {
        n2.children.forEach(c => unmount(c))
      }
      setElementText(container, n2.children)
    } else if (Array.isArray(n2.children)) {
      // 新的子节点为【多节点】


      if (Array.isArray(n1.children)) {
        /**
        * 方法一：简单diff
        */
        // const oldChildren = n1.children
        // const newChildren = n2.children
        // let lastIndex = 0
        // for (let i = 0; i < newChildren.length; i++) {
        //   const newVNode = newChildren[i]
        //   let find = false
        //   let j = 0
        //   for (j; j < oldChildren.length; j++) {
        //     const oldVNode = oldChildren[j]

        //     if (oldVNode.key === newVNode.key) {
        //       find = true
        //       patch(oldVNode, newVNode, container)
        //       // 0、1、2
        //       if (j < lastIndex) {
        //         const prevVNode = newChildren[i - 1]
        //         if (prevVNode) {
        //           const anchor = prevVNode.el?.nextSibling
        //           insert(newVNode.el!, container, anchor)
        //         }
        //       } else {
        //         lastIndex = j
        //       }
        //       break
        //     }
        //   }
        //   if (!find) {
        //     console.log('add node', newVNode, i);
        //     const prevVNode = newChildren[i - 1]
        //     let anchor: ChildNode | null = null
        //     if (prevVNode) {
        //       // 存在则取下一个节点
        //       anchor = prevVNode.el?.nextSibling!
        //     } else {
        //       anchor = container.firstChild
        //     }
        //     patch(null, newVNode, container, anchor!)
        //   }
        // }
        // // 处理该删除的元素
        // for (let i = 0; i < oldChildren.length; i++) {
        //   const oldVNode = oldChildren[i]
        //   const has = newChildren.find(newVNode => newVNode.key === oldVNode.key)
        //   if (!has) {
        //     unmount(oldVNode)
        //   }
        // }

        /**
        // /**
        //  * 方法二：双端diff
        //  */
        // patchKeyedChildren(n1, n2, container)

        /**
         * 方法三：快速diff
          */
        quickPatchKeyedChildren(n1, n2, container)

      } else {
        // 旧的节点时【文本类型】或者【空节点】
        setElementText(container, "") // 先清空旧节点
        n2.children.forEach(c => patch(null, c, container)) // 再渲染新节点
      }
    } else {
      // 新的子节点为【空节点】

      // 旧子节点为【多节点】清空
      if (Array.isArray(n1.children)) {
        n1.children.forEach(c => unmount(c))
      } else {
        // 旧的节点时【文本类型】或者【空节点】
        setElementText(container, "")
      }
    }
  }

  /**
   * 双端diff
   * @param n1 旧的vNode
   * @param n2 新的vNode
   * @param container 容器dom
   */
  function patchKeyedChildren(n1: VNode, n2: VNode, container: HTMLElement) {
    const oldChildren = n1.children as VNode[]
    const newChildren = n2.children as VNode[]

    let oldStartIdx = 0
    let oldEndIdx = oldChildren.length - 1
    let oldStartVNode = oldChildren[oldStartIdx]
    let oldEndVNode = oldChildren[oldEndIdx]

    let newStartIdx = 0
    let newEndIdx = newChildren.length - 1
    let newStartVNode = newChildren[newStartIdx]
    let newEndVNode = newChildren[newEndIdx]
    console.log('init', [...container.childNodes].map(el => el.innerText));

    while (oldStartIdx <= oldEndIdx && newStartIdx <= newEndIdx) {

      // 按照头头、尾尾、头尾、尾头分别比较
      if (!oldStartVNode) {
        oldStartVNode = oldChildren[++oldStartIdx]
      } else if (!oldEndVNode) {
        oldEndVNode = oldChildren[--oldEndVNode]
      } else if (oldStartVNode.key === newStartVNode.key) {
        // 头头比较命中
        patch(oldStartVNode, newStartVNode, container)

        oldStartVNode = oldChildren[++oldStartIdx]
        newStartVNode = newChildren[++newStartIdx]
      } else if (oldEndVNode.key === newEndVNode.key) {
        // 尾尾比较命中
        patch(oldEndVNode, newEndVNode, container)

        oldEndVNode = oldChildren[--oldEndIdx]
        newEndVNode = newChildren[--newEndIdx]
      } else if (oldStartVNode.key === newEndVNode.key) {
        // 头尾比较命中
        patch(oldStartVNode, newEndVNode, container)
        // 移动真实dom
        const anchor = oldEndVNode.el!.nextSibling
        insert(oldStartVNode.el!, container, anchor)

        oldStartVNode = oldChildren[++oldStartIdx]
        newEndVNode = newChildren[--newEndIdx]
      } else if (oldEndVNode.key === newStartVNode.key) {
        // 尾头比较命中
        patch(oldEndVNode, newStartVNode, container)
        // 移动真实dom
        const anchor = oldStartVNode.el!
        insert(oldEndVNode.el!, container, anchor)

        oldEndVNode = oldChildren[--oldEndIdx]
        newStartVNode = newChildren[++newStartIdx]
      } else {
        // 特殊情况，上述四种比较都无法命中时
        // 查找newStartVnode与之对应的旧vNode下标
        const idxInOld = oldChildren.findIndex(oldVNode => oldVNode?.key === newStartVNode.key)
        if (idxInOld > 0) {
          const moveInVNode = oldChildren[idxInOld]
          patch(moveInVNode, newStartVNode, container)
          // 移动真实dom
          const anchor = oldStartVNode.el!
          insert(moveInVNode.el!, container, anchor)
          // 已经被移动了，当前旧的节点置空
          oldChildren[idxInOld] = undefined

          newStartVNode = newChildren[++newStartIdx]
        } else {
          // 新增的节点
          console.log(newStartVNode);
          patch(null, newStartVNode, container, oldStartVNode.el)
          newStartVNode = newChildren[++newStartIdx]
        }
      }

      // 新增节点特殊情况：旧子节点索引越界，新子节点存在尚未渲染节点
      if (oldEndIdx < oldStartIdx && newStartIdx <= newEndIdx) {
        for (let i = newStartIdx; i <= newEndIdx; i++) {
          const nextPos = i + 1
          // 挂载到当前节点的下一个新节点之前
          const anchor = nextPos < newChildren.length ? newChildren[nextPos].el : null
          // patch(null, newChildren[i], container,oldStartVNode.el) // 有bug
          patch(null, newChildren[i], container, anchor!)
        }
      }

      // 删除节点特殊情况，新节点索引越界，旧节点尚存在未删除的节点
      if (newEndIdx < newStartIdx && oldStartIdx <= oldEndIdx) {
        console.log('delete');

        for (let i = oldStartIdx; i <= oldEndIdx; i++) {
          unmount(oldChildren[i])
        }
      }

      console.log('container', [...container.childNodes].map(el => el.innerText));
    }
  }

  /**
   * 获取数组最长递增子序列（返回值为下标）
   * @param arr 待操作数组
   * @returns 
   */
  function getSequence(arr: number[]) {
    const p = arr.slice()
    const result = [0]
    let i, j, u, v, c
    const len = arr.length
    for (i = 0; i < len; i++) {
      const arrI = arr[i]
      if (arrI !== 0) {
        j = result[result.length - 1]
        if (arr[j] < arrI) {
          p[i] = j
          result.push(i)
          continue
        }
        u = 0
        v = result.length - 1
        while (u < v) {
          c = ((u + v) / 2) | 0
          if (arr[result[c]] < arrI) {
            u = c + 1
          } else {
            v = c
          }
        }
        if (arrI < arr[result[u]]) {
          if (u > 0) {
            p[i] = result[u - 1]
          }
          result[u] = i
        }
      }
    }
    u = result.length
    v = result[u - 1]
    while (u-- > 0) {
      result[u] = v
      v = p[v]
    }
    return result
  }


  function getLIS(arr: number[]) {
    const tails = []
    const prev = new Array(arr.length).fill(-1)
    const tailIndices = []

    for (let i = 0; i < arr.length; i++) {
      const num = arr[i]

      // 二分查找第一个 >= num 的位置
      let left = 0
      let right = tails.length

      while (left < right) {
        const mid = (left + right) >> 1

        if (tails[mid] < num) {
          left = mid + 1
        } else {
          right = mid
        }
      }

      // 记录当前元素的前驱索引
      if (left > 0) {
        prev[i] = tailIndices[left - 1]
      }

      // 更新 tails 和对应的原数组索引
      tails[left] = num
      tailIndices[left] = i
    }

    // 根据前驱索引还原 LIS
    const result = []
    let index = tailIndices[tails.length - 1]

    while (index !== undefined && index !== -1) {
      // result.push(arr[index])
      result.push(index)
      index = prev[index]
    }

    return result.reverse()
  }

  function getLIS2(arr: number[]) {
    const tail: number[] = [] // 存储当前遍历到的最小数集合
    const tailIndices = [] // tail下标
    const prev = new Array(arr.length).fill(-1) // tail当前元素的前驱元素下标

    for (let i = 0; i < arr.length; i++) {
      let left = 0
      let right = tail.length

      const value = arr[i]
      // 找到tail中第一个大于value的元素
      while (left < right) {
        let mid = (left + right) >> 1
        if (tail[mid] < value) {
          left = left + 1
        } else {
          right = mid
        }
      }
      tail[left] = arr[i]
      tailIndices[left] = i
      if (left > 0) {
        prev[i] = tailIndices[left - 1]
      }
    }
    console.log('tail', tail);
    console.log('tailIndices', tailIndices);
    console.log('prev', prev);
    // tail最后一个元素为最长递增子序列的最后一个元素
    let idx = tailIndices[tail.length - 1]
    const indxs: number[] = []
    const values: number[] = []
    while (idx > -1) {
      indxs.push(idx)
      values.push(arr[idx])
      idx = prev[idx]
    }

    return { indxs: indxs.reverse(), values: values.reverse() }
  }
  const arr1 = [0, 8, 4, 12, 2, 10]
  const arr2 = [2, 6, 3, 4, 1, 5]
  // console.log(`数组[${arr2}]最长递增子序列为：${getLIS2(arr2).values}\n\n\n\n\n\n\n\n\n\n`);

  /**
   * 快速diff
   * @param n1 旧的vNode
   * @param n2 新的vNode
   * @param container 容器dom
   */
  function quickPatchKeyedChildren(n1: VNode, n2: VNode, container: HTMLElement) {
    const oldChildren = n1.children as VNode[]
    const newChildren = n2.children as VNode[]
    let j = 0 // 新旧起始节点
    let oldEndIdx = oldChildren.length - 1
    let newEndIdx = newChildren.length - 1
    let oldStartVNode = oldChildren[j]
    let newStartVNode = newChildren[j]
    let oldEndVNode = oldChildren[oldEndIdx]
    let newEndVNode = newChildren[newEndIdx]

    console.log(oldStartVNode);
    console.log(newEndVNode);

    // 1.预处理（收尾双向遍历到不能复用为止）
    // 1.1 预比较处理头部
    while (oldStartVNode.key === newStartVNode.key) {
      patch(oldStartVNode, newStartVNode, container)
      // 防止数组下标越界
      if (j >= oldChildren.length - 1 || j >= oldChildren.length - 1) {
        break
      }
      j++
      oldStartVNode = oldChildren[j]
      newStartVNode = newChildren[j]
    }

    // 1.1 预比较处理尾部
    while (oldEndVNode.key === newEndVNode.key) {
      patch(oldEndVNode, newEndVNode, container)
      if (oldEndIdx <= 0 || newEndIdx <= 0) {
        break
      }
      oldEndVNode = oldChildren[--oldEndIdx]
      newEndVNode = newChildren[--newEndIdx]

    }

    // 1.2 处理理想状况下的新增、删除节点（新或旧节点遍历完毕时）

    // 1.2.1 旧节点越界则需要新增新节点
    if (oldEndIdx < j && j <= newEndIdx) {
      for (let i = j; i <= newEndIdx; i++) {
        const nextPos = i + 1
        const anchor = nextPos < newChildren.length ? newChildren[nextPos].el : null
        patch(null, newChildren[i], container, anchor!)
      }
    }
    // 1.2.2 新节点越界则需要删除旧节点
    if (newEndIdx < j && j <= oldEndIdx) {
      for (let i = j; i <= oldEndIdx; i++) {
        unmount(oldChildren[i])
      }
    }

    // 1.3 预处理完成且新旧节点均未遍历完成
    const count = newEndIdx - j + 1 // 预处理后剩余的新节点数量
    console.log('count', count);

    const source = new Array(count).fill(-1) // 存储当前新节点所对应的旧节点索引
    const oldIdxMap: Record<any, string | number> = {}
    for (let i = j; i <= newEndIdx; i++) {
      const newKey = newChildren[i].key!
      oldIdxMap[newKey] = i
    }

    let pos = 0
    let patched = 0
    let moved = false // 是否需要移动真实dom
    for (let i = j; i <= oldEndIdx; i++) {
      const oldVNode = oldChildren[i]
      const oldVNodeKey = oldVNode.key!
      const oldIdx = oldIdxMap[oldVNodeKey] as number
      // 理想状态下，需要移动的节点都操作了，剩下的就只剩下旧节点的删除了（old:A、B、C、D new:B、D）
      if (patched < count) {
        if (oldIdx !== undefined) {
          source[Number(oldIdx) - j] = i
          patch(oldVNode, newChildren[oldIdx], container)
          if (oldIdx < pos) {
            moved = true
            patched++
          } else {
            pos = Number(oldIdx)
          }
        } else {
          // 没找到则是旧的独有删除
          unmount(oldVNode)
        }
      } else {
        unmount(oldVNode)
      }
    }
    const sourceLIS = getLIS(source)
    console.log('sourceLIS', sourceLIS);

    // 1.4 处理需要移动的元素
    if (moved) {
      // 从j重新计算为0时，新节点最后一位下标
      let restNewEndIdx = count - 1
      let lisEndIdx = sourceLIS.length - 1
      for (restNewEndIdx; restNewEndIdx >= 0; restNewEndIdx--) {

        // -1 是因为不用再遍历
        const currentIdx = restNewEndIdx + j
        // console.log(restNewEndIdx, currentIdx, newChildren[currentIdx]);

        if (source[restNewEndIdx] === -1) {
          const nextPos = currentIdx + 1
          const anchor = nextPos < newChildren.length ? newChildren[nextPos].el : null
          patch(null, newChildren[currentIdx], container, anchor!)
        } else if (sourceLIS[lisEndIdx] !== restNewEndIdx) {
          const oldIdx = source[restNewEndIdx]
          const nextPos = currentIdx + 1
          console.log('ccc', currentIdx, nextPos, newChildren[nextPos]);
          const anchor = nextPos < newChildren.length ? newChildren[nextPos].el : null
          console.log('insert', newChildren[currentIdx], oldChildren[oldIdx].el, anchor);

          insert(oldChildren[oldIdx].el!, container, anchor!)
        } else {
          lisEndIdx > 0 && lisEndIdx--
        }
      }
    }

    console.log('source', source, sourceLIS);


  }

  // 更新元素
  function patchElement(n1: VNode, n2: VNode) {
    const el = n2.el = n1.el!

    const oldProps = n1.props || {}
    const newProps = n2.props || {}

    // 更新新增或变化的属性
    for (const key in newProps) {
      if (newProps[key] !== oldProps[key]) {
        patchProps(el as any, key, oldProps[key], newProps[key])
      }
    }

    // 删除旧属性
    for (const key in oldProps) {
      if (!(key in newProps)) {
        patchProps(el as any, key, oldProps[key], null)
      }
    }

    // 更新子节点
    patchChildren(n1, n2, el)
  }

  function patch(n1: VNode | null, n2: VNode, container: Container, anchor?: Node) {
    // 更新，但是不可复用
    if (n1 && n1?.type !== n2.type) {
      unmount(n1!)
      n1 = null
    }

    const { type } = n2
    if (typeof type === 'string') {
      // string表示渲染正常html元素
      if (!n1) {
        // 没有旧的vNode则为首次渲染
        mountElement(n2, container, anchor)
      } else {
        patchElement(n1, n2)
      }
    } else if (type === Text) {
      // 文本节点
      if (!n1) {
        const el = n2.el = createText(n2.children as string)
        insert(el, container)
      } else {
        const el = n2.el = n1!.el
        if (n1!.children !== n2.children) {
          // el!.nodeValue = n2.children as string
          setText(el!, n2.children as string)
        }
      }
    } else if (type === Comment) {
      // 注释节点
      if (!n1) {
        const el = n2.el = createComment(n2.children as string)
        insert(el, container)
      } else {
        const el = n2.el = n1!.el
        if (n1!.children !== n2.children) {
          setComment(el!, n2.children as string)
        }
      }
    } else if (type === Fragment) {
      // 片段节点（其中children只支持Array类型）
      if (Array.isArray(n2.children)) {
        if (!n1) {
          n2.children.forEach(c => {
            mountElement(c, container)
          })
        } else {
          // 不关注片段节点，直接更新子节点即可
          patchChildren(n1, n2, container)
        }
      } else {
        console.error(`当前Fragment节点下，children类型为【${typeof n2.children}】,期望类型为【Array】`)
      }

    } else if (typeof type === 'object' && type.__isTeleport) {
      type?.process?.(n1, n2, container, anchor!, {
        patch,
        patchChildren,
        move(vNode, target) {
          const isComponent = typeof vNode.type === 'object'
          insert(!isComponent ? vNode.el! : vNode.component?.subTree?.el!, target)
        }
      })
    } else if (typeof type === 'object' || typeof type === 'function') {
      // 渲染普通组件与函数式组件
      if (!n1) {
        if (n2.keptAlive) {
          n2.keepAliveInstance?.__activate(n2, container, anchor)
        } else {
          mountComponent(n2, container, anchor)
        }
      } else {
        patchComponent(n1, n2, container)
      }
    }

  }

  function mountElement(vNode: VNode, container: Container, anchor?: Node) {
    const el = vNode.el = createElement(vNode.type)
    if (typeof vNode.children === 'string') {
      setElementText(el, vNode.children)
    } else if (Array.isArray(vNode.children)) {
      vNode.children.forEach(node => {
        patch(null, node, el)
      });
    }

    // 有属性则处理
    const props = vNode.props
    if (props) {
      for (const key in props) {
        const _key = key as keyof typeof props
        patchProps(el, _key, null, props[_key])
      }
    }
    const isNeedTransition = !!vNode?.transition
    if (isNeedTransition) {
      vNode?.transition?.beforeEnter(el)
    }
    insert(el, container, anchor)
    if (isNeedTransition) {
      vNode?.transition?.enter(el)
    }
  }

  const queue = new Set<fn>()
  let isFlashing = false
  const p = Promise.resolve()
  function flashQueue(fn: fn) {
    queue.add(fn)
    if (!isFlashing) {
      isFlashing = true
      p.then(() => {
        try {
          console.log('queue', queue);
          queue.forEach(fn => fn())
        } finally {
          isFlashing = false
        }
      })
    }
  }

  /**
   * 挂载组件
   * @param vNode 
   * @param container 
   * @param anchor 
   */
  function mountComponent(vNode: VNode, container: Container, anchor?: Node) {
    let componentType = vNode.type as Component

    if (typeof vNode.type === 'function') {
      console.log('函数组件', vNode.type, vNode.type.props);
      componentType = {
        render: vNode.type,
        props: vNode.type.props,
        data: () => ({}),
        name: vNode.type.name,
      }
    }
    const state = reactive(componentType?.data?.() || {})
    const { beforeCreate, created, beforeMount, mounted, beforeUpdate, updated, props: propsOptions, setup, beforeDestroy, destroyed } = componentType
    let render = componentType.render

    beforeCreate && beforeCreate()
    const [props, attrs] = resolveProps(propsOptions || {}, vNode.props || {})

    let slots = {}
    if (typeof vNode.children === 'object' && !Array.isArray(vNode.children)) {
      slots = vNode.children
    }
    const instance: ComponentInstance = {
      state,
      props: shallowReactive(props),
      attrs: shallowReactive(attrs),
      slots,
      isMounted: false,
      subTree: null,
      mounted: [],
      keepAliveCtx: null
    }


    console.log('instance55', vNode);

    const __isKeepAlive = (vNode.type as Component).__isKeepAlive!
    if (__isKeepAlive) {
      instance.keepAliveCtx = {
        move(vNode: VNode, parent: HTMLElement, anchor?: Node | null) {
          insert(vNode.component?.subTree?.el!, parent, anchor)
        },
        createElement
      }
    }

    function emit(event: string, ...args: any[]) {
      const eventName = `on${event[0].toUpperCase()}${event.substring(1)}`
      console.log('emit', eventName, event, args);
      if (eventName in props) {
        props[eventName](...args)
      } else {
        console.error(`【${eventName}】在父组件上不存在！`)
      }
    }

    // 执行处理setup函数
    const setupContext: SetupContext = { attrs, emit, slots }
    setCurrentComponentInstance(instance)
    const setupResult = setup && setup(shallowReadonly(instance.props), setupContext)
    setCurrentComponentInstance(null)

    let setupState: any = null
    if (typeof setupResult === 'function') {
      if (render) {
        console.warn(`setup函数已经存在render,将覆盖组件的render方法`)
      }
      render = setupResult as any
    } else {
      setupState = setupResult
    }

    const renderContext = new Proxy(instance, {
      get(target, p, reciver) {
        const { state, props, slots } = target
        const k = p as string
        if (k === '$slots') {
          return slots
        }
        if (k in state) {
          return state[k]
        } else if (k in props) {
          return props[k]
        } else if (setupState && k in setupState) {
          return setupState[k]
        } else {
          console.error(`${k} is not defined`)
        }
      },
      set(target, p, newVal) {
        const { state, props } = target
        const k = p as string
        if (k in state) {
          state[k] = newVal
        } else if (k in props) {
          console.warn(`${k} in props is readonly`)
        } else if (setupState && k in setupState) {
          setupState[k] = newVal
        } else {
          console.error(`${k} in props is undefined`)
          return false
        }
        return true
      }
    })

    vNode.component = instance
    created && created(renderContext)

    const effectFn = () => {
      const subTree = (render && render.call(renderContext, renderContext))!

      if (!instance.isMounted) {
        beforeMount && beforeMount(renderContext)
        patch(null, subTree, container, anchor)
        mounted && mounted(renderContext)
        instance.mounted.forEach(hook => hook.call(renderContext))
      } else {
        beforeUpdate && beforeUpdate(renderContext)
        patch(instance.subTree, subTree, container, anchor)
        updated && updated(renderContext)
      }
      instance.subTree = subTree
    }
    effect(effectFn, {
      scheduler: () => {
        flashQueue(effectFn)
      }
    })

    setTimeout(() => {
      // renderContext.foo = '333'
      // renderContext.foo = '666'
      // renderContext.foo = '999'
      // renderContext.title = '4645'
    }, 3000);

  }

  /**
   * 更新组件
   * @param n1 
   * @param n2 
   * @param container 
   */
  function patchComponent(n1: VNode, n2: VNode, container: HTMLElement) {
    const instance = n2.component = n1.component
    const props = instance!.props as any
    const attrs = instance!.attrs as any
    const [nextProps, nextAttrs] = resolveProps((n2.type as Component)?.props || {}, n2.props || {})
    console.log('n1', n1);
    console.log('n2', n2);

    for (const key in nextAttrs) {
      if (!Object.hasOwn(nextAttrs, key)) { continue; }
      props[key] = nextProps[key]
    }
    for (const key in props) {
      if (!Object.hasOwn(props, key)) { continue; }
      if (!(key in nextProps)) {
        delete props[key]
      }
    }

    for (const key in nextAttrs) {
      if (!Object.hasOwn(nextAttrs, key)) { continue; }
      attrs[key] = nextAttrs[key]
    }
    for (const key in attrs) {
      if (!Object.hasOwn(attrs, key)) { continue; }
      if (!(key in nextAttrs)) {
        delete attrs[key]
      }
    }

    console.log('patchComponent', instance);
  }

  return { render }
}

function resolveProps(options: object, propsData: Record<any, any>) {
  const props: Record<any, any> = {}
  const attrs: Record<any, any> = {}
  for (const key in propsData) {
    const value = propsData[key]
    if (key in options || key.startsWith('on')) {
      props[key] = value
    } else {
      attrs[key] = value
    }
  }
  return [props, attrs]
}

function shouldSetAsProps(el: HTMLElement, key: string) {
  if (key === 'form' && el.tagName === 'INPUT') {
    return false
  }
  return key in el
}

function normalizeClass(propsClass:
  string |
  Record<string, boolean> |
  (string | Record<string, boolean>)[],
  classNameArr: string[] = []) {
  if (typeof propsClass === 'string') {
    classNameArr.push(propsClass)
  }

  if (Array.isArray(propsClass)) {
    propsClass.forEach(item => {
      normalizeClass(item, classNameArr)
    })
  } else if (typeof propsClass === 'object' && propsClass !== null) {
    Object.keys(propsClass).forEach(key => {
      const value = propsClass[key]
      value && (classNameArr.push(key))
    })
  }

  return classNameArr.join(' ')
}

function patchStyle(el: HTMLElement, propsStyle: Record<string, boolean>) {
  for (const key in propsStyle) {
    if (!Object.hasOwn(propsStyle, key)) continue;

    el.style[key] = propsStyle[key];
  }
  // if (Array.isArray(propsStyle)) {
  //   propsStyle.forEach(item => {
  //     setStyle(item, styleNameArr)
  //   })
  // } else if (typeof propsStyle === 'object' && propsStyle !== null) {
  //   Object.keys(propsStyle).forEach(key => {
  //     const value = propsStyle[key]
  //     value && (styleNameArr.push(key))
  //   })
  // }

}

const renderer = createRenderer({
  // 创建元素
  createElement(tag: string) {
    return document.createElement(tag)
  },
  // 设置元素文字
  setElementText(el: Container, text: string) {
    el.innerText = text
  },
  // 在父元素指定位置插入元素
  insert(el: HTMLElement, parent: HTMLElement, anchor: Node | null = null) {
    parent.insertBefore(el, anchor)
  },
  patchProps(el, key: string, prevValue: any, nextValue: any) {
    if (/^on/.test(key)) {
      const invokes = el._evi || (el._evi = {})
      let invoke = invokes[key]
      const eventName = key.slice(2).toLocaleLowerCase()
      if (nextValue) {
        if (!invoke) {
          invoke = el._evi[key] = (e: Event) => {
            const invValue = invoke.value
            // 事件执行时间早于事件绑定时间，则不执行
            if (e.timeStamp < invoke.attached!) {
              return
            }
            if (Array.isArray(invValue)) {
              invValue.forEach(cb => cb(e))
            } else {
              invoke.value(e)
            }
          }
          invoke.value = nextValue
        } else {
          // 更新当前invoke存储的事件
          invoke.value = nextValue
        }
        invoke.attached = performance.now()

        el.addEventListener(eventName, invoke)
      } else {
        // 没有新的props应该移除旧的事件
        el.removeEventListener(eventName, invoke)
      }

    } else if (key === 'class') {
      // 该方法设置class性能最好
      el.className = normalizeClass(nextValue)
    } else if (key === 'style') {
      patchStyle(el, nextValue)
    } else if (shouldSetAsProps(el, key)) {
      // dom的properties中存在该html的attributes
      // HTMLElement 上有大量只读属性，这里按 Vue 的做法当作可写索引签名处理
      const target = el as unknown as Record<string, any>
      const type = typeof target[key]
      if (type === 'boolean' && nextValue === '') {
        target[key] = true
      } else {
        target[key] = nextValue
      }
    } else {
      el.setAttribute(key, nextValue)
    }
  },
  createText(text: string) {
    return document.createTextNode(text)
  },
  setText(el: Container, text: string) {
    el.nodeValue = text
  },
  createComment(text: string) {
    return document.createComment(text)
  },
  setComment(el: Container, text: string) {
    el.nodeValue = text
  },
})

/**
 * 1.渲染测试
 */
// const vNode: VNode = {
//   type: 'div',
//   props: {
//     id: 'container',
//     class: 'container'
//   },
//   children: [
//     {
//       type: 'h2',
//       props: { id: 'h2', class: { foo: true, bar: false } },
//       children: "渲染测试"
//     },
//     {
//       type: 'button',
//       props: {
//         id: 'btn',
//         class: ['haha heiehi', { six: true, seven: false, eight: true }],
//         disabled: false,
//         onClick: [
//           (e: Event) => {
//             console.log('btn click111', e);
//           },
//           (e: Event) => {
//             console.log('btn click222', e);
//           },
//         ],
//         onMouseDown: (e: Event) => {
//           console.log('btn mousedown', e);
//         }
//       },
//       children: '你好呀！👋'
//     }
//   ]

// }

// const vNode2: VNode = {
//   type: 'div',
//   props: {
//     id: 'container2',
//     class: 'container2'
//   },
//   children: [
//     {
//       type: 'h2',
//       props: { id: 'h22', class: { foo2: true, bar2: false } },
//       children: "渲染测试22"
//     },
//     {
//       type: 'button',
//       props: { id: 'btn2', class: ['haha2 heiehi2', { six2: true, seven2: false, eight2: true }], disabled: '' },
//       children: '你好呀222！👋'
//     },
//     {
//       type: 'main',
//       props: { id: 'main' },
//       children: [
//         {
//           type: Text,
//           props: { id: 'text' },
//           children: "下面有个注释和无序列表！！！"
//         },
//         {
//           type: Comment,
//           props: { id: 'comment' },
//           children: "这是一个注释...,下面是一个无序列表"
//         },
//         {
//           type: 'ul',
//           children: [
//             {
//               type: Fragment,
//               children: [
//                 { type: 'li', props: { class: 'li1' }, children: '列表一' },
//                 { type: 'li', props: { class: 'li2' }, children: '列表二' },
//                 { type: 'li', props: { class: 'li3' }, children: '列表三' },
//                 { type: 'li', props: { class: 'li4' }, children: '列表四' },
//                 { type: 'li', props: { class: 'li5' }, children: '列表五' },
//                 { type: 'li', props: { class: 'li6' }, children: '列表六' },
//               ]
//             }
//           ]
//         }

//       ]
//     }
//   ]

// }
// renderer.render(vNode, document.querySelector('#app')!)
// renderer.render(vNode2, document.querySelector('#app')!)

/**
 * 2.render响应式更新
 */
// const bol = ref(false)
// effect(() => {
//   // 创建 vnode
//   const vnode = {
//     type: 'div',
//     props: bol.value ? {
//       onClick: (e: Event) => {
//         console.log(e.timeStamp);
//         alert('父元素 clicked')
//       }
//     } : {},
//     children: [
//       {
//         type: 'p',
//         props: {
//           onClick: () => {
//             bol.value = true
//           }
//         },
//         children: 'text'
//       }
//     ]
//   }
//   // 渲染 vnode
//   renderer.render(vnode, document.querySelector('#app')!)
// })


/**
 * 3.diff测试用例
 */
// // eg1:
// const oldVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '3', key: 3 },
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '2', key: 2 }
//   ]
// }
// const newVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '2', key: 2 },
//     { type: 'p', children: '3', key: 3 },
//   ]
// }

// // eg2: 双端比较特殊情况（第一轮比较无法命中🎯）
// const oldVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '2', key: 2 },
//     { type: 'p', children: '3', key: 3 },
//     { type: 'p', children: '4', key: 4 },
//   ]
// }
// const newVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '2', key: 2 },
//     { type: 'p', children: '4', key: 4 },
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '3', key: 3 },
//   ]
// }

// // eg3: 添加元素
// const oldVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '2', key: 2 },
//     { type: 'p', children: '3', key: 3 },
//   ]
// }
// const newVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '4', key: 4 },
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '3', key: 3 },
//     { type: 'p', children: '2', key: 2 },
//   ]
// }
// // eg4: 添加元素（特殊情况，旧子节点索引越界）
// const oldVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '2', key: 2 },
//     { type: 'p', children: '3', key: 3 },
//   ]
// }
// const newVNode = {
//   type: 'div',
//   children: [
//     // { type: 'p', children: '4', key: 4 },
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '3', key: 3 },
//     { type: 'p', children: '2', key: 2 },

//     { type: 'p', children: '4', key: 4 },
//     { type: 'p', children: '5', key: 5 },
//     { type: 'p', children: '6', key: 6 },
//   ]
// }

// // eg5: 移除元素
// const oldVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '2', key: 2 },
//     { type: 'p', children: '3', key: 3 },
//   ]
// }
// const newVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '3', key: 3 },
//   ]
// }

// // eg6: 混合测试
// const oldVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '4', key: 4 },
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '2', key: 2 },
//     { type: 'p', children: '5', key: 5 },
//     { type: 'p', children: '3', key: 3 },
//   ]
// }
// const newVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '3', key: 3 },
//     { type: 'p', children: '4', key: 4 },
//     { type: 'p', children: '6', key: 6 },
//   ]
// }

/**
 * 快速diff测试用例
 */
// // eg1: 新增节点
// const oldVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '2', key: 2 },
//     { type: 'p', children: '3', key: 3 },
//   ]
// }
// const newVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '4', key: 4 },
//     { type: 'p', children: '2', key: 2 },
//     { type: 'p', children: '3', key: 3 },
//   ]
// }

// // eg2: 删除节点
// const oldVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '2', key: 2 },
//     { type: 'p', children: '3', key: 3 },

//   ]
// }
// const newVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '3', key: 3 },
//   ]
// }

// // eg3: 混合测试
// const oldVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '2', key: 2 },
//     { type: 'p', children: '3', key: 3 },
//     { type: 'p', children: '4', key: 4 },
//     { type: 'p', children: '6', key: 6 },
//     { type: 'p', children: '5', key: 5 },

//   ]
// }
// const newVNode = {
//   type: 'div',
//   children: [
//     { type: 'p', children: '1', key: 1 },
//     { type: 'p', children: '3', key: 3 },
//     { type: 'p', children: '4', key: 4 },
//     { type: 'p', children: '2', key: 2 },
//     { type: 'p', children: '7', key: 7 },
//     { type: 'p', children: '5', key: 5 },
//   ]
// }

// // 首次挂载
// renderer.render(oldVNode, document.querySelector('#app')!)
// setTimeout(() => {
//   // 1 秒钟后更新
//   renderer.render(newVNode, document.querySelector('#app')!)
// }, 3000);


/**
 * 组件的实现原理
 */
interface SetupContext {
  attrs: object;
  emit: (event: string, ...args: any[]) => void;
  slots: Record<string, (...args: any[]) => VNode>
}
export interface Component<TData extends object = object> {
  name: string;
  data?: () => TData;
  props?: Record<string, any>
  attrs?: Record<string, any>
  setup?(props: object, setupContext: SetupContext): VNode | object;
  render?(this: TData, state?: TData): VNode;
  beforeCreate?: () => void;
  created?: (state: object) => void;
  beforeMount?: (state: object) => void;
  mounted?: (state: object) => void;
  beforeUpdate?: (state: object) => void;
  updated?: (state: object) => void;
  beforeDestroy?: () => void;
  destroyed?: () => void;
  __isKeepAlive?: boolean;
  __isTeleport?: boolean;
  process?: (n1: VNode | null, n2: VNode, container: HTMLElement, anchor: Node, internals: Internals) => void;
}

export function defineComponent<TData extends object>(com: Component<TData>) {
  return com
}
// const MyComponent = defineComponent({
//   name: 'MyComponent',
//   data() {
//     return {
//       foo: 'Hello Vue',
//       sum: 0
//     }
//   },
//   props: {
//     title: String,
//   },
//   render() {
//     return {
//       type: 'div',
//       children: [
//         {
//           type: 'p',
//           children: `foo 的值是 ${this.foo}`
//         },
//         {
//           type: 'p',
//           children: `title 的值是 ${(this as any).title}`
//         },
//         {
//           type: 'br',
//           children: ''
//         }
//       ]
//     }
//   }
// })

// renderer
//   .render(
//     {
//       type: MyComponent,
//       props: {
//         title: 'Jensen Huang is out!',
//         p: 'haha',
//         j: 'xixi'
//       },
//       children: ''
//     },
//     document.querySelector('#app')!
//   )

// renderer
//   .render(
//     {
//       type: MyComponent,
//       props: {
//         title: 'Jensen Huang is back!!!',
//         p: 'haha66',
//         q: 'mi99'
//       },
//       children: ''
//     },
//     document.querySelector('#app')!
//   )


// const MyComponent2 = defineComponent({
//   name: 'MyComponent2',
//   data() {
//     return {
//       foo: 'Hello Vue',
//       sum: 0
//     }
//   },
//   props: {
//     title: String,
//   },
//   setup(state, setupContext) {
//     const { emit } = setupContext

//     onMounted(() => {
//       logger.info(`组件【MyComponent2】声明周期【onMounted】钩子函数执行`)
//     })

//     return function () {
//       emit('getList', 1, 2)
//       emit('detail', { id: '112345', code: 11 })
//       emit('heiehi', { id: '545455' }) // 父组件不存在的方法

//       return {
//         type: 'div',
//         children: [
//           // header插槽
//           {
//             type: Fragment,
//             children: [
//               {
//                 type: 'header',
//                 children: [{ type: Text, children: '这是一个预留的【header】插槽位=>' }, this?.$slots?.header() || {}]
//               }
//             ]
//           },
//           {
//             type: 'p',
//             children: `setup foo 的值是 ${this.foo}`
//           },
//           // body插槽
//           {
//             type: Fragment,
//             children: [
//               {
//                 type: 'main',
//                 children: [{ type: Text, children: '这是一个预留的【body】插槽位=>' }, this?.$slots?.body() || {}]
//               }
//             ]
//           },
//           {
//             type: 'p',
//             children: `setup title 的值是 ${this.title}`
//           },
//           // footer插槽
//           {
//             type: Fragment,
//             children: [
//               {
//                 type: 'footer',
//                 children: [{ type: Text, children: '这是一个预留的【footer】插槽位=>' }, this?.$slots?.footer() || {}]
//               }
//             ]
//           },
//           {
//             type: 'br',
//             children: ''
//           },
//           {
//             type: 'br',
//             children: ''
//           },
//           {
//             type: 'br',
//             children: ''
//           }
//         ]
//       }
//     }
//   },
//   render() {
//     return {
//       type: 'div',
//       children: [
//         {
//           type: 'p',
//           children: `foo 的值是 ${this.foo}`
//         },
//         {
//           type: 'p',
//           children: `title 的值是 ${(this as any).title}`
//         },
//         {
//           type: 'br',
//           children: ''
//         }
//       ]
//     }
//   }
// })

// renderer
//   .render(
//     {
//       type: MyComponent2,
//       props: {
//         title: 'Jensen Huang is back!!!',
//         p: 'haha66',
//         q: 'mi99',
//         onGetList(a: number, b: number) {
//           console.log(`子组件emit，触发父组件的自定义事件onGetList(${a},${b})`);
//         },
//         onDetail(obj: { id: string, code: number }) {
//           console.log(`子组件emit，触发父组件的自定义事件onDetail(${JSON.stringify(obj)})`);
//         }
//       },
//       // 组件的 children 会被编译成一个对象
//       children: {
//         header() {
//           return { type: 'h1', props: { style: { fontStyle: "italic" } }, children: '我是标题' }
//         },
//         body() {
//           return { type: 'section', props: { style: { fontStyle: "italic" } }, children: '我是内容' }
//         },
//         footer() {
//           return { type: 'p', props: { style: { fontStyle: "italic" } }, children: '我是注脚' }
//         }
//       },
//     },
//     document.querySelector('#app')!
//   )



/**
 * 调用重试demo
 */
// function fetchMockError() {
//   return new Promise((resolve, reject) => {
//     setTimeout(() => {
//       Math.random() < .9 ? reject('请求出错了~') : resolve([{ id: '1', name: 'jack' }])
//     }, 1000)
//   })
// }
// function load(onError: (retry: fn, fail: fn) => void) {
//   const res = fetchMockError()
//   return res.catch((err) => {
//     return new Promise((resolve, reject) => {
//       const retry = () => resolve(load(onError))
//       const fail = () => reject(err)
//       onError(retry, fail)
//     })
//   })

// }
// load((retry, fail) => {
//   retry()
//   console.log('重试');
// }).then(res => {
//   console.log(res);
// })


/**
 * 异步组件调用demo
 */
// const MyComponent = defineComponent({
//   name: 'MyComponent',
//   data() {
//     return {
//       foo: 'Hello Vue',
//       sum: 0
//     }
//   },
//   props: {
//     title: String,
//   },
//   render() {
//     return {
//       type: 'div',
//       children: [
//         {
//           type: 'p',
//           children: `foo 的值是 ${this.foo}`
//         },
//         {
//           type: 'p',
//           children: `title 的值是 ${(this as any).title}`
//         },
//         {
//           type: 'br',
//           children: ''
//         }
//       ]
//     }
//   }
// })

// function fetchMockComponent() {
//   return new Promise((resolve, reject) => {
//     setTimeout(() => {
//       Math.random() < .8 ? reject('组件加载出错了~') : resolve(MyComponent)
//     }, 1000)
//   })
// }

// const asyncCom = defineAsyncComponent({
//   loader: () => fetchMockComponent(),
//   onError(retry, fail, retries) {
//     console.log(retries);
//     retry()
//   },
// })
// console.log('asyncCom',asyncCom.setup());


// /**
//  * 函数式组件
//  */
// function MyFuncComponent(props: { title: string }): VNode {
//   return { type: 'h1', children: props.title }
// }
// MyFuncComponent.props = {
//   title: String
// }
// renderer.render({
//   type: MyFuncComponent,
//   props: { title: '标题呀！' },
//   children: ""
// }, document.querySelector('#app')!)




/**
 * 内建组件和模块
 */
// // 1.keepAlive
// const MyComponent = defineComponent({
//   name: 'MyComponent',
//   data() {
//     return {
//       foo: 'Hello Vue',
//       sum: 0
//     }
//   },
//   props: {
//     title: String,
//   },
//   render() {
//     return {
//       type: 'div',
//       children: [
//         {
//           type: 'h1',
//           children: `${(this as any).title}`
//         },
//         {
//           type: 'p',
//           children: `foo 的值是 ${this.foo}`
//         },
//         {
//           type: 'br',
//           children: ''
//         }
//       ]
//     }
//   }
// })

// renderer.render({
//   type: KeepAlive,
//   children: {
//     default: () => {
//       return {
//         type: MyComponent,
//         props: {
//           title: 'KeepAlive中的MyComponent1'
//         },
//         children: ''
//       }
//     }
//   }
// }, document.querySelector('#app')!)

// renderer.render({
//   type: KeepAlive,
//   children: {
//     default: () => {
//       return {
//         name: 'MyComponent',
//         type: MyComponent,
//         props: {
//           title: 'KeepAlive中的MyComponent2'
//         },
//         children: ''
//       }
//     }
//   }
// }, document.querySelector('#app')!)


/**
 * Teleport组件
 */
interface Internals {
  patchChildren: (n1: VNode, n2: VNode, container: HTMLElement) => void;
  patch: (n1: VNode | null, n2: VNode, container: Container, anchor?: Node) => void;
  move: (vNode: VNode, parent: HTMLElement) => void
}
const Teleport = {
  __isTeleport: true,
  process(n1: VNode, n2: VNode, container: HTMLElement, anchor: Node, internals: Internals) {
    const { patch, patchChildren, move } = internals


    const to = n2?.props?.to
    const target = typeof to === 'string' ? document.querySelector(to) : to
    if (!n1) {
      if (Array.isArray(n2.children)) {
        n2.children.forEach(c => patch(null, c, target, anchor))
      }
    } else {
      patchChildren(n1, n2, container)
      // Teleport目标挂载组件变化
      if (n2.props?.to !== n1.props?.to) {
        if (Array.isArray(n2.children)) {
          n2.children.forEach(c => move(c, target))
        }
      }
    }
  }
}
function renderTeleport() {
  return {
    type: Teleport as unknown as Component,
    props: {
      to: 'body'
    },
    // 以普通 children 的形式代表被 Teleport 的内容
    children: [
      { key: 1, type: 'h1', children: 'Title' },
      { key: 2, type: 'p', children: 'content' }
    ]
  }
}

function renderTeleport2() {
  return {
    type: Teleport as unknown as Component,
    props: {
      to: '#app'
    },
    // 以普通 children 的形式代表被 Teleport 的内容
    children: [
      { key: 1, type: 'h1', children: 'Title666' },
      { key: 2, type: 'p', children: 'content666' }
    ]
  }
}
renderer.render(renderTeleport(), document.querySelector('#app')!)
setTimeout(() => {
  renderer.render(renderTeleport2(), document.querySelector('#app')!)
}, 3000);

// /**
//  * Transition组件
//  */
// const Transition = {
//   __isTransition: true,
//   setup(props: any, { slots }: any) {
//     return () => {
//       const vNode = slots.default?.()
//       vNode.transition = {
//         beforeEnter: (el: HTMLElement) => {
//           el.classList.add('enter-from')
//           el.classList.add('enter-active')
//         },
//         enter(el: HTMLElement) {
//           requestAnimationFrame(() => {
//             el.classList.remove('enter-from')
//             el.classList.add('enter-to')

//             el.addEventListener('transitionend', () => {
//               el.classList.remove('enter-to')
//               el.classList.remove('enter-active')
//             })
//           })
//         },
//         leave(el: HTMLElement, performRemove: fn) {
//           el.classList.add('leave-from')
//           el.classList.add('leave-active')
//           document.body.offsetHeight

//           requestAnimationFrame(() => {
//             el.classList.remove('leave-from')
//             el.classList.add('leave-to')

//             el.addEventListener('transitionend', performRemove)
//           })
//         }
//       }

//       return vNode
//     }
//   }
// }
// function renderTransition() {
//   return {
//     type: Transition as unknown as Component,
//     children: {
//       default() {
//         return { type: 'div', children: '我是需要过渡的元素' }
//       }
//     }
//   }
// }


// renderer.render(renderTransition(), document.querySelector('#app')!)
// setTimeout(() => {
//   renderer.render(
//     { type: 'p', children: 'h' },
//     document.querySelector('#app')!
//   )
// }, 3000)
