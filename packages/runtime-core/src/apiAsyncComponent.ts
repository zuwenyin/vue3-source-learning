import { onUnmounted, ref } from "vue";
import { defineComponent, type Component } from "./renderer.js";

type fn = (...args: any[]) => any;

interface Options {
  loader: () => Promise<any>;
  delay?: number; // 单位：ms
  timeout?: number; // 单位：ms
  loadingComponent?: Component;
  errorComponent?: Component;
  onError?: (retry: fn, fail: fn, retries: number) => void
}

export function defineAsyncComponent(options: Options | Options['loader']) {
  if (typeof options === 'function') {
    options = { loader: options }
  }

  const { loader, delay = 200, timeout, loadingComponent, errorComponent, onError } = options

  let retries = 0
  function load() {
    return loader().catch(err => {
      return new Promise((resolve, reject) => {
        const retry = () => {
          resolve(load())
          retries++
        }
        const fail = () => reject(err)

        onError && onError(retry, fail, retries)
      })
    })
  }
  return {
    name: 'AsyncComponentWrapper',
    setup() {
      let InnerComp: any = null;
      let loading = ref(false)
      let loaded = ref(false)
      let error = ref<any>(null)

      // 延迟开启loading
      let loadingTimer = null
      if (delay) {
        loadingTimer = setTimeout(() => {
          loading.value = true
        }, delay)
      } else {
        loading.value = true
      }
      onUnmounted(() => clearTimeout(loadingTimer!))

      let timeoutTimer = null
      if (timeout) {
        timeoutTimer = setTimeout(() => {
          error.value = new Error(`异步组件加载超时${timeout}ms！`)
          throw error.value
        }, timeout)
      }

      // 延迟loading组件
      load().then(com => {
        InnerComp = com
        loaded.value = true
      }).catch(err => {
        error.value = err
      }).finally(() => {
        loading.value = false
        clearTimeout(loadingTimer!)
        clearTimeout(timeoutTimer!)
      })

      const placeholder = { type: Text, children: '' }
      return () => {
        if (loaded.value) {
          return { type: InnerComp }
        } else if (loading.value && loadingComponent) {
          return { type: loadingComponent }
        } else if (error.value && errorComponent) {
          return { type: errorComponent, props: err }
        } else {
          return placeholder
        }
      }
    }
  }
}
