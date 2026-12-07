import express from 'express'
import { AppError, errorHandler } from './middlewares/error-handler.js'
import hotelsRoute from "./routes/hotels-route.js"
import countriesRoute from "./routes/countries-route.js"
const STUDENT_ID = 6812346789

const app = express()
app.use(express.json())

app.set("json replacer", (key, value) =>
    typeof value === "bigint" ? value.toString() : value
);
app.use((req, res, next) => {
    res.on("close", () => {
        console.log('REQUEST METHOD:', req.method)
        console.log('REQUEST PATH:', req.path)
    });
    next()
})

// appForId.use("/api/???",yourRoute)
app.use("/api/hotels", hotelsRoute)
app.use("/api/countries", countriesRoute)

app.use((req, res) => {
  throw new AppError(404, `Route ${req.method} ${req.originalUrl} not found`)
})

app.use(errorHandler)

app.listen(3000, () => {
    console.log(`Final Exam API for ${STUDENT_ID} listening on port 3000`)
    console.log('Server is already in use. ...');
    console.log('----------------------------------------------');
})



