fetch(' https://books.toscrape.com/robots.txt')
.then((response)=>{
    if(response.status == 404)
        console.log("no robots file found")

    else
        return response;
}).catch((error)=>console.log(error.message))