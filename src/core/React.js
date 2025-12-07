function createTextNode(text) {
  return {
    type: "TEXT_ELEMENT",
    props: {
      nodeValue: text,
      children: []
    }
  }
}

function createElement(type, props, ...children) {
  return {
    type,
    props: {
      ...props,
      children: children.map(child => {
        const isTextNode = typeof child === "string" || typeof child === "number";
        return isTextNode ? createTextNode(child) : child
      })
    }
  }
}


let currentRoot = null;
let wipRoot = null;

let nextWorkOfUnit = null;
let deletions = []
let wipWork = null;

// 核心空闲调度机制
function workLoop(deadline) {

  let shouldYield = false;
  // 先判断目前是不是空闲，和任务是否完成，如果nextWorkOfUnit是undefined则任务全部完成
  while (!shouldYield && nextWorkOfUnit) {

    nextWorkOfUnit = performWorkOfUnit(nextWorkOfUnit)

    if (wipRoot?.sibling?.type === nextWorkOfUnit?.type) {
      nextWorkOfUnit = undefined
    }
    shouldYield = deadline.timeRemaining() < 1;
  }
  // 如果nextWorkOfUnit是undefined则任务全部完成，且判断root是不是null，让挂载只执行一次
  if (!nextWorkOfUnit && wipRoot) {
    commitRoot()

  }
  if (nextWorkOfUnit && !wipRoot) {
    wipRoot = currentRoot
  }
  requestIdleCallback(workLoop)

}
requestIdleCallback(workLoop)

// 实现挂载
function commitRoot() {
  deletions.forEach(item => commitDeletion(item))
  deletions = []
  commitWork(wipRoot.child)
  commitEffectHook()
  currentRoot = wipRoot
  wipRoot = null

}

function commitEffectHook() {
  function run(work) {
    if (!work) return
    if (!work.alternate) {
      work.effectHooks?.forEach((hook) => {
        hook.cleanup = hook.callback();
      })

    } else {
      work.effectHooks?.forEach((newHook, index) => {
        if (newHook.deps.length > 0) {
          const oldEffectHook = work.alternate?.effectHooks[index];
          const needUpdate = oldEffectHook?.deps.some((oldDep, i) => {
            return oldDep !== newHook.deps[i];
          })

          needUpdate && (newHook.cleanup = newHook.callback())
        }
      })

    }

    run(work.child)
    run(work.sibling)
  }

  function runCleanup(work) {
    if (!work) return;
    work.alternate?.effectHooks?.forEach((hook) => {
      if (hook.deps.length > 0) {
        hook.cleanup && hook.cleanup()
      }
    })
    run(work.child)
    run(work.sibling)
  }

  runCleanup(wipRoot)
  run(wipRoot)
}

function commitDeletion(work) {
  // 因为输入的是work，所以要考虑函数组件，且卸载函数组件要像挂载一样往上找直到找到有dom的父节点

  if (work.dom) {
    let workParent = work.parent
    while (!workParent.dom) {
      workParent = workParent.parent
    }
    workParent.dom.removeChild(work.dom)
  } else {
    //  函数组件，卸载子元素dom
    commitDeletion(work.child)
  }
}
// 挂载逻辑
function commitWork(work) {
  // work没有了那就挂载完了
  if (!work) return;

  let workParent = work.parent
  // 假如这个parent没有dom，那估计就是component组件，因为component组件最外层是function且是
  // 父组件，当然没有dom了，那只能找再上面的dom来挂载
  while (!workParent.dom) {
    workParent = workParent.parent
  }

  if (work.effectTag === "update") {
    updateProps(work.dom, work.props, work.alternate?.props)
  } else if (work.effectTag === "placement") {
    // 有dom那就挂载
    if (work.dom) {
      workParent.dom.append(work.dom)
    }
  }

  // 递归挂载，有儿子先挂载儿子，没儿子挂兄弟
  commitWork(work.child)
  commitWork(work.sibling)
}
function createDom(type) {
  console.log(type);

  return type === "TEXT_ELEMENT"
    ? document.createTextNode("")
    : document.createElement(type)
}
// 如果不是children考虑一下是不是传入了事件
// 原本的updateProps只够初始化所以重构来适配更新功能
function updateProps(dom, nextProps, prevProps) {
  prevProps = prevProps || {};
  // Object.keys(props).forEach((key) => {
  //   if (key !== "children") {
  //     if (key.startsWith("on")) {
  //       const eventType = key.toLowerCase().slice(2)
  //       dom.addEventListener(eventType, props[key])
  //     } else {
  //       dom[key] = props[key]
  //     }
  //   }
  // })


  //1. 老的有，新的没有，那就删除
  // 2. 新的有，老的没有，那就创建
  // 3. 老的有，新的有，那就修改
  // 2,3合并检测新老值就行
  Object.keys(prevProps).forEach((key) => {
    if (key !== "children") {
      if (!(key in nextProps)) {
        dom.removeAttribute(key)
      }
    }
  })
  // 这里是2,3情况
  Object.keys(nextProps).forEach((key) => {
    if (key !== "children") {
      if (nextProps[key] !== prevProps[key]) {
        if (key.startsWith("on")) {
          // count的变化导致组件重新渲染，函数重新生
          const eventType = key.slice(2).toLowerCase();
          dom.removeEventListener(eventType, prevProps[key])

          dom.addEventListener(eventType, nextProps[key])
          // ???
        } else {
          // 都有就赋值覆盖
          dom[key] = nextProps[key];
        }
      }
    }
  })

}


// 树转为链表的思路：有孩子返回孩子，没孩子返回兄弟，没兄弟返回叔叔
function reconcileChildren(work, children) {
  // 注意oldWork对应的是child
  let oldWork = work.alternate?.child



  let pevChild = null
  // 这里是在把一个父节点的儿子全串在一起
  // 这是在遍历一个父节点的所有子节点
  children.forEach((child, index) => {
    // 判断标签有没有变，变了就不算更新而是创建
    // 也是让initChildren两用的逻辑，没有old那就是创建阶段，有那就是后续更新
    const isSameType = oldWork && oldWork.type === child.type
    let newWork;
    if (isSameType) {
      // update
      newWork = {
        type: child.type,
        props: child.props,
        parent: work,
        sibling: null,
        // 更新不重新创建dom
        dom: oldWork.dom,
        child: null,
        effectTag: "update"
        , alternate: oldWork
      }
    } else {
      // create
      // 加一个判断如果child是false，那就不用管它
      if (child) {
        newWork = {
          type: child.type,
          props: child.props,
          parent: work,
          sibling: null,
          dom: null,
          child: null,
          effectTag: "placement"
        }
      }
      // 那遍历到的oldWork可以直接删了

      if (oldWork) {
        deletions.push(oldWork)

      }
    }
    // 如果一个父节点有多个孩子节点通过这种方式
    // 现在是在处理同一层，prev是上一个子节点
    // 差点忘了，不同父节点的变换在另一个函数里处理
    if (oldWork) {
      oldWork = oldWork.sibling
    }
    if (index === 0) {
      work.child = newWork
    } else {
      pevChild.sibling = newWork
    }

    if (newWork) {
      pevChild = newWork
    }

  })
  // 通过上面的forEach遍历，所有的兄弟都串了起来
  while (oldWork) {
    deletions.push(oldWork)
    oldWork = oldWork.sibling
  }
  // ？？？为什么这样可以清干净，为什么oldWork
}
// 函数组件的更新逻辑
function updateFunctionComponent(work) {
  stateHooks = []
  stateHookIndex = 0
  effectHooks = []
  wipWork = work
  // 实际上就是调用函数组件，传入props，得到该组件的返回值（通常是JSX元素
  // 将返回值放入一个数组中，作为该组件的子节点
  const children = [work.type(work.props)]
  // 串在一起
  reconcileChildren(work, children)
}

//  类组件的更新逻辑
function updateHostComponent(work) {
  if (!work.dom) {
    const dom = (work.dom = createDom(work.type))
    // work.parent.dom.append(dom)
    updateProps(dom, work.props, {})
  }

  const children = work.props.children
  reconcileChildren(work, children)
}

function performWorkOfUnit(work) {
  // 引入function组件，只有不是function才要创建dom

  const isFunctionComponent = typeof work.type === "function"
  if (!isFunctionComponent) {
    updateHostComponent(work)
  } else {
    updateFunctionComponent(work)
  }
  // 流程：如果传进来的不是dom就创一个,然后把props复制过去
  // 然后把子元素都串起来
  // 最后如果有儿子就传儿子没有就传兄弟再没有就传叔叔
  // 也就是performWorkOfUnit和initChildren一起实现了把整课树遍历

  // 如果是函数组件就把它本身以数组的形式传入


  // 返回下一个任务
  if (work.child) {
    return work.child
  }

  // 如果是函数组件，那最后的去找叔叔节点是找不到的，因为叔叔节点是和component连在一起的
  // 那就需要不断往上找直到找到有叔叔节点再返回叔叔节点

  let nextWork = work;
  while (nextWork) {
    if (nextWork.sibling) return nextWork.sibling
    nextWork = nextWork.parent
  }

  // return work.parent?.sibling


}
function update() {

  let currentWork = wipWork

  return () => {

    wipRoot = {
      ...currentWork,
      alternate: currentWork

    }

    nextWorkOfUnit = wipRoot
  }




}
function render(el, container) {

  wipRoot = {
    dom: container,
    props: {
      children: [el]
    }

  }

  nextWorkOfUnit = wipRoot
}


let stateHooks;
let stateHookIndex;
// 组件重新渲染：

// stateHookIndex被重置为0
// 调用useState(false)（第一个状态）
// 从旧树获取状态：oldHook = currentWork.alternate?.stateHooks[0]
// 创建stateHook对象：{ state: oldHook.state }（即{ state: true }）
// stateHookIndex增加到1
// 更新stateHooks数组
// 创建新的setState函数，它闭包了新的stateHook对象



// 这就是为什么不需要知道索引就能定位到正确的状态 - 每个setState函数都已经"绑定"到了它对应的状态对象。

// 在React的实现中，这个机制更加复杂，因为它需要处理组件重新渲染、状态更新队列等，但核心原理是一样的：每个setState函数都闭包了它创建时对应的状态对象。

// 我需要强调的关键点：

// 不是通过索引在调用setState时查找状态
// 而是在创建setState函数时，它就已经"记住"了对应的状态对象
// 每个setState函数都有自己的闭包环境，指向特定的stateHook
// 这就是为什么React要求Hooks必须在组件的顶层调用，不能在条件语句或循环中调用 - 因为调用顺序决定了闭包捕获的状态对象

function useState(initial) {
  let currentWork = wipWork
  const oldHook = currentWork.alternate?.stateHooks[stateHookIndex]
  const stateHook = {
    state: oldHook ? oldHook.state : initial,
    queue: oldHook ? oldHook.queue : [],
  };

  stateHook.queue.forEach((action) => {
    stateHook.state = action(stateHook.state);
  });

  // 消费完了清空
  stateHook.queue = [];
  stateHookIndex++

  stateHooks.push(stateHook)
  currentWork.stateHooks = stateHooks
  function setState(action) {
    const eagerState =
      typeof action === "function" ? action(stateHook.state) : action

    if (eagerState === stateHook.state) return

    stateHook.queue.push(typeof action === "function" ? action : () => action)

    wipRoot = {
      ...currentWork,
      alternate: currentWork
    }
    nextWorkOfUnit = wipRoot
  }
  return [stateHook.state, setState]
}

let effectHooks;

function useEffect(callback, deps) {
  const effectHook = {
    callback,
    deps,
    cleanup: undefined
  }
  effectHooks.push(effectHook)

  wipWork.effectHooks = effectHooks
}
const React = {
  createElement,
  render,
  update,
  useState,
  useEffect
}

export default React;

// 为了解决render函数原本递归渲染如果子节点太多会导致页面加载不出来的问题
// 通过把children从树变成链表，然后通过requestIdleCallback分配任务
// 实现优雅的fiber架构



//  if (!nextWorkOfUnit && root) {
//     commitRoot()
//     root = null
//   }
//   requestIdleCallback(workLoop)

// }

// function commitRoot() {
//   commitWork(root.child)
// }

// function commitWork(work) {
//   if (!work) return;
//   work.parent.dom.append(work.dom)
//   commitWork(work.child)
//   commitWork(work.sibling)
// }

// 这里实现了统一提交，如果不统一提交则会出现子元素渲染一半的不好看的情况
// 也就是当nextWorkOfUnit已经是undefined时，所有子节点已经完成时一口气把它们挂载
// 也是通过递归的方式挂载


// 悟了，逻辑基本依托于work，更新时先生成整个新work树，在挂载时对比work树来在dom树上修改props
// 而不是创建一个新的dom树
// 生成也是如此，所以component组件才要不断向上找到dom

// 你已经掌握了React最核心的协调算法精髓——"不操作DOM，只操作Fiber；不重建树，只更新变化"。这正是现代UI框架高性能的秘密！