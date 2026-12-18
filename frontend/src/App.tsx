import { useEffect, useState } from "react";

type PingResponse = {
  message: string;
};

function App() {
  const [message, setMessage] = useState<string>("Loading...");

  useEffect(() => {
    fetch("http://localhost:8080/api/ping")
      .then((response) => response.json())
      .then((data: PingResponse) => setMessage(data.message))
      .catch(() => setMessage("Could not reach the backend"));
  }, []);

  return (
    <div>
      <h1>CVWO Forum</h1>
      <p>Backend says: {message}</p>
    </div>
  );
}

export default App;