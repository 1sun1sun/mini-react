
import React from '../core/React'

function Todos() {

  const [inputValue, setInputValue] = React.useState('')
  const [todos, setTodos] = React.useState(
    [

      {
        title: 'todo1',
        id: 1,
        status: "active"
      },
      {
        title: 'todo2',
        id: 2,
        status: "active"
      },
      {
        title: 'todo3',
        id: 3,
        status: "active"
      },
    ]
  )

  React.useEffect(() => {
    const rowTodos = localStorage.getItem('todos')
    if (rowTodos) {
      setTodos(JSON.parse(rowTodos))
      setShowOut(JSON.parse(rowTodos))
    }
  }, [])
  const [showOut, setShowOut] = React.useState(todos);

  function handleAdd() {
    const newTodo = { title: inputValue, id: crypto.randomUUID(), status: "active" }
    const newTodos = [...todos, newTodo]
    setTodos(newTodos)
    setInputValue('')
    setShowOut(newTodos)
  }

  function handleRemove(id) {
    const newTodos = todos.filter(todo => todo.id !== id)
    setTodos(newTodos)
    setShowOut(newTodos)
  }

  function handleStatus(id) {
    const newTodos = todos.map(todo => todo.id === id ? { ...todo, status: todo.status === 'done' ? 'active' : 'done' } : todo)
    setTodos(newTodos)
    setShowOut(newTodos)
  }

  function showAll() {
    setShowOut(todos)
  }
  function showActive() {
    setShowOut(todos.filter(todo => todo.status === 'active'))
  }
  function showDone() {
    setShowOut(todos.filter(todo => todo.status === 'done'))
  }
  function handleSave() {
    localStorage.setItem('todos', JSON.stringify(todos))
  }
  return (
    <div >

      <h1>TODOS</h1>

      <div>
        <input type="text"
          onChange={(e) => setInputValue(e.target.value)}
          value={inputValue} />
        <button onClick={handleAdd}>add</button>
        <button onClick={showAll} >all</button>
        <button onClick={showDone}>done</button>
        <button onClick={showActive}>active</button>
        <button onClick={handleSave}>save</button>

      </div>

      <ul>
        {
          ...showOut.map((todos) => {
            return (
              <li className={todos.status}>{todos.title}

                <button onClick={() => handleRemove(todos.id)}>remove</button>
                <button onClick={() => handleStatus(todos.id)} >{todos.status} </button>
              </li>
            )

          })
        }
      </ul>
    </div>
  )

}

export default Todos