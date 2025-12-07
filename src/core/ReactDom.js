import React from './React.js'


const ReactDOM = {
  createRoot(container) {
    return {
      render(App) {
        React.render(App,container);
      }
    }
  }
}

export default ReactDOM

// 为了完全模仿React，把挂载部分打包出来

// const ReactDOM1={
//   createRoot1(container){
//     return {
//       render(App){
//         React.render(App,container)
//       }

//     }
//   }
// }