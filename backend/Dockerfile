# Stage 1: build the Go program
FROM golang:1.27-alpine AS build
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o server .

# Stage 2: a small image that only holds the finished program
FROM alpine:3
WORKDIR /app
COPY --from=build /app/server .
EXPOSE 8080
CMD ["./server"]