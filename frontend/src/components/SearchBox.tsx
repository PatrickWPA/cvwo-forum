import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Box, TextField } from "@mui/material";

// SearchBox sits in the top bar and opens the search results page.
function SearchBox() {
  const navigate = useNavigate();
  const [text, setText] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = text.trim();
    if (query.length < 2) {
      return;
    }
    navigate(`/search?q=${encodeURIComponent(query)}`);
  }

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ mr: 2 }}>
      <TextField
        size="small"
        placeholder="Search posts"
        value={text}
        onChange={(e) => setText(e.target.value)}
        sx={{ bgcolor: "white", borderRadius: 1, width: { xs: 140, sm: 240 } }}
        slotProps={{ htmlInput: { "aria-label": "Search posts", maxLength: 100 } }}
      />
    </Box>
  );
}

export default SearchBox;