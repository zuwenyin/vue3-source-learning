import { currentComponentInstance, defineComponent, type ComponentInstance, type VNode } from "./renderer.js"

export const KeepAlive = defineComponent({
  name: "__KEEP_ALIVE",
  __isKeepAlive: true,
  props: {
    include: RegExp,
    exclude: RegExp,
  },
  setup(props, { slots }: any) {
    const cache = new Map()
    const instance = currentComponentInstance!
    const { move, createElement } = instance.keepAliveCtx!
    // 暴露两个方法
    instance.__activate = (vNode, container, anchor) => {
      move?.(vNode, container, anchor)
    }

    const storageContainer = createElement?.('div')
    instance.__deActivate = (vNode) => {
      move?.(vNode, storageContainer)
    }

    return () => {
      const rawVNode = slots?.default?.() as VNode

      // KeepAlive元素包裹的，则不是组件处理
      if (typeof rawVNode.type !== 'object') {
        return
      }

      const name = rawVNode.name
      if (name && ((props.include && !props.include.test(name)) || (props.exclude && props.exclude.test(name)))) {
        return rawVNode
      }

      const cachedVNode = cache.get(rawVNode.type)
      if (cachedVNode) {
        console.log('cachedVNode获取');
        rawVNode.component = cachedVNode.component
        rawVNode.keptAlive = true
      } else {
        console.log('首次渲染KeepAlive插槽');
        cache.set(rawVNode.type, rawVNode)
      }

      // 卸载组件时候，发现该标记，不真正卸载
      rawVNode.shouldKeepAlive = true
      rawVNode.keepAliveInstance = instance

      return rawVNode
    }
  }
})