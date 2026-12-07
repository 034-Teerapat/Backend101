import express from 'express'
import productRoute from "./routes/product-route.js";
import brandRoute from "./routes/brand-route.js";
import {errorHandler} from "./middlewares/error-handler.js";

const app = express()
app.use(express.json())

app.use((req, res, next) => {
    console.log(`--> [INCOMING] [${req.method} ${req.url}`);
    next();
});

app.set("json replacer", (key, value) =>
    typeof value === "bigint" ? value.toString() : value
);
// app.use('/examples', exRouter)
app.use('/brands', brandRoute)
app.use('/products', productRoute)

app.listen(3000, () => {
    console.log('Example app listening on port 3000')
})

app.use(errorHandler);