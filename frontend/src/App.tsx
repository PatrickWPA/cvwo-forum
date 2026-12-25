import { AppBar, Button, Container, Toolbar, Typography } from "@mui/material";
import { Link as RouterLink, Route, Routes, useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import SearchBox from "./components/SearchBox";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import MyPostsPage from "./pages/MyPostsPage";
import PostPage from "./pages/PostPage";
import RegisterPage from "./pages/RegisterPage";
import SearchPage from "./pages/SearchPage";
import TopicPage from "./pages/TopicPage";

function App() {
  const { user, isLoading, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/");
  }

  return (
    <>
      <AppBar position="static">
        <Toolbar>
          <Typography
            variant="h6"
            component={RouterLink}
            to="/"
            sx={{ flexGrow: 1, color: "inherit", textDecoration: "none" }}
          >
            CVWO Forum
          </Typography>
                    <SearchBox />

          {!isLoading && user && (
            <>
              <Button color="inherit" component={RouterLink} to="/my-posts">
                My posts
              </Button>
              <Typography sx={{ mx: 2 }}>Logged in as {user.username}</Typography>
              <Button color="inherit" onClick={handleLogout}>
                Log out
              </Button>
            </>
          )}

          {!isLoading && !user && (
            <>
              <Button color="inherit" component={RouterLink} to="/login">
                Log in
              </Button>
              <Button color="inherit" component={RouterLink} to="/register">
                Register
              </Button>
            </>
          )}
        </Toolbar>
      </AppBar>

      <Container sx={{ mt: 4 }}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/topics/:id" element={<TopicPage />} />
          <Route path="/posts/:id" element={<PostPage />} />
          <Route path="/my-posts" element={<MyPostsPage />} />
                    <Route path="/search" element={<SearchPage />} />
        </Routes>
      </Container>
    </>
  );
}

export default App;