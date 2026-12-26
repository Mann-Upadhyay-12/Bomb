// Reads the heist's "choose a building" picture (three buildings side by side) and works out each
// building's floor outline from its roof, for the Map tab. The reading and tracing code is copied from
// https://heist-new.pages.dev/ (Cipher desk 6.4); only the wrapping and the exports at the bottom are ours.
let hmCardShift, hmReadCards, hmFloors, hmOutline;

/* Three-building selection reader. Name descriptors are individual glyphs,
   including fallback shapes from Noto Serif, DejaVu Serif and Lora. */
(()=>{
const glyphs=[["W",19.0,"AAAAAADMgBcEy69gfyLnb7DvhPMv4v/Z4gv53P3AB/9k/5AD/gDvYAHcAL8wAAAAAAAAAAAAAAAAAAAA"],["e",10.1,"AAAAAAAAAAAAAAAAAAAAAUZ3ZBBd/HfP1s/6Zo797/uZmZiv+0ESZRbO/+yDAAAAAAAAAAAAAAAAAAAA"],["e",10.0,"AAAAAAAAAAAAAAAAAAAAAmd3YxCP+mjvs//2Zr/7//mZmZff+DEUcyne/uthAAAAAAAAAAAAAAAAAAAA"],["e",11.0,"AAAAAAAAAAAAAAAAAAAAAUd3YwAr/Hffop/7dr/5v/yZmZZu/FETcwSu/tthAAAAAAAAAAAAAAAAAAAA"],["s",8.6,"AAAAAAAAAAAAAAAAAAAAJpq6h4bf+2R72r7+yFQyFIvv/9iFISW+/Xvd3e2mAAAAAAAAAAAAAAAAAAAA"],["s",8.0,"AAAAAAAAAAAAAAAAAAAANpq6mIvv/HRZ387/2XQzFIvf/+yFIRSd/3rd3e7KAAAAAAAAAAAAAAAAAAAA"],["s",9.0,"AAAAAAAAAAAAAAAAAAAAJpu6iJPf+2WM1M/+uFMxFIzv/rWFISfP63vd3eyTAAAAAAAAAAAAAAAAAAAA"],["t",7.7,"AAAAAAAAEkQgACfP/VEAet/+qHZp3/6XUxbP/VEAFs/9UQAWz/1iAQOM7+7KAAAAAAAAAAAAAAAAAAAA"],["t",7.0,"AAAAAAABI1QhAEnv/FEAnP/9qHeL//2XVDnv/FEAOe/8UQA57/xiEQSd7/7bAAAAAAAAAAAAAAAAAAAA"],["t",8.0,"AAAAAAAAEjUxAASv/nIAaM/+uHdHz/6nUwOv/nIAA6/+cgADr/6DEQBb7/7LAAAAAAAAAAAAAAAAAAAA"],["b",11.0,"AiIAAAC+6iAAAH/6IAAAf/2ruDB//GbP5X/6IG78f/ogbv1/+iKe+G//7uxgAAAAAAAAAAAAAAAAAAAA"],["r",8.9,"AAAAAAAAAAAAAAAAAAAANGZEZ2K+/t3e/V3/pBN3Xf6CAABd/nEAAFzZMAAAAAAAAAAAAAAAAAAAAAAA"],["r",8.0,"AAAAAAAAAAAAAAAAAAAARWY0Z2Xv/s3N/87+swNnzv2BAADO/WEAAL3HIAAAAAAAAAAAAAAAAAAAAAAA"],["r",9.0,"AAAAAAAAAAAAAAAAAAAANXU0d1Hf/t3e6Y79ciV2jvxQAACO/FAAAI3GEAAAAAAAAAAAAAAAAAAAAAAA"],["o",11.0,"AAAAAAAAAAAAAAAAAAAAAmm7liBt/HfP1t/VAF3978QATP6v6CKe+Ra+7uthAAAAAAAAAAAAAAAAAAAA"],["o",11.0,"AAAAAAAAAAAAAAAAAAAAAmm7pzBd/Ga/59/mAE3+79UAPP+P+iGO+wW+7uxhAAAAAAAAAAAAAAAAAAAA"],["o",11.0,"AAAAAAAAAAAAAAAAAAAAAmm7pzBd/Ga/59/mAE3+79UAPP+P+iGO+wW+7uxhAAAAAAAAAAAAAAAAAAAA"],["k",10.7,"EiEAAADe5gAAAL/mAAAAv+Ymd2S/5jrsUb/r3pIAv/7v1QC/50z9YK2BA57pAAAAAAAAAAAAAAAAAAAA"],["k",10.0,"EiEAAADe9gAAAN/2AAAA3/YVZmXf9gn+kt/6z8IA3//v9gDf9i3/kd2QAo78EQAAAREAAAAAAAAAAAAA"],["k",11.0,"EjEAAADf1gAAAL/WAAAAv9YmeHO/1jvrML/r34EAv/7vxAC/5kz9QK2BA67oAAAAAAAAAAAAAAAAAAAA"],["M",15.8,"AAAAAADN0wAI3a/7EC3+r+9An/6tr7Pr/q1f6+burRv/pO6tFO407pkAmgK+AAAAAAAAAAAAAAAAAAAA"],["M",15.0,"AAAAAADd1AAG3c/7EBz/zu9gXv/Mr8LL38s++vXPyxv/wc/LBP9wz7cAixCOAAAAAAAAAAAAAAAAAAAA"],["M",16.0,"AAAAAADN1QAH3Y/9EB3/j+9gj/+Pn8Lr/49O+/b/jxn/sv+PEu8y/3sQihG+AAAAAAAAAAAAAAAAAAAA"],["u",10.3,"AAAAAAAAAAAAAAAAAAAAZ5kRV5qv/CF+/m/8ID3+b/wgPf5v/WSO/hjf/pneAAAAAAAAAAAAAAAAAAAA"],["u",10.0,"AAAAAAAAAAAAAAAAAAAAZ5khV4q//TBe/3/9MA3/f/0wDf9//mN+/xnf/qjeAAAAAAAAAAAAAAAAAAAA"],["u",11.0,"AAAAAAAAAAAAAAAAAAAAZ5gSZ6mP+yKe/D77IH78Pvsgfvw+/FSv/Bff/ZvsAAAAAAAAAAAAAAAAAAAA"],["m",16.0,"AAAAAAAAAAAAAAAAAAAARmd0V3K/2O/K/Y+Qr0Luj5CvQu6PkK9C7o+ArjLcAAAAAAAAAAAAAAAAAAAA"],["m",16.0,"AAAAAAAAAAAAAAAAAAAANmZ1R3Of6N/Z7k+gj4DPT6CPcL9PoI9wv0+gj3C+AAAAAAAAAAAAAAAAAAAA"],["m",16.0,"AAAAAAAAAAAAAAAAAAAANmZ1R3Of6N/Z7k+gj4DPT6CPcL9PoI9wv0+gj3C+AAAAAAAAAAAAAAAAAAAA"],["S",10.3,"AAAAABAnvN3KxM/nNI333+kwAnVd//yVEAFa7//WEAAVv/7bUhFt/Tje7u2kAAAAAAAAAAAAAAAAAAAA"],["S",10.0,"AAAAABEozd3K1d/mI435//kxAWVt//2mEAFa7//oIAAUv//rYhFd/zje/+2lAAAAAAAAAAAAAAAAAAAA"],["S",11.0,"AAAAABAWvd3LsZ/nNJ7jv+oxA2Ir/+yUEAFK3//DIAAVv/u8cxF++hfO/+yCAAAAAAAAAAAAAAAAAAAA"],["n",10.6,"AAAAAAAAAAAAAAAAAAAANWZXdkG//qjP+l/8IE39X/wgTf1f/CBN/V77IE3rAAAAAAAAAAAAAAAAAAAA"],["n",10.0,"AAAAAAAAAAAAAAAAAAAAJFY2ZlK//8mu/l//QAr/X/9ACv9f/0AK/1/+QAr+AREAAREAAAAAAAAAAAAA"],["n",11.0,"AAAAAAAAAAAAAAAAAAAANXZnd0Cf/qjP+D78MG37Pvwwbfw+/DBt/D77MF3oAAAAAAAAAAAAAAAAAAAA"],["h",10.2,"EjIAAADO/CAAAH/8IAAAf/2bunJ//oWf/X/8IC3/f/wgLf9//CAt/3/8EC39AAAAAAAAAAAAAAAAAAAA"],["h",10.0,"EjIAAADP/AAAAI/8AAAAj/2LunKP/nSf/o/8AD7/j/wAPv+P/AA+/4/7AD39AAAAAAAAAAAAAAAAAAAA"],["h",11.0,"AjIQAACu/DAAAD78MAAAPv2rulE+/oWu+T78ME39PvwwTf0+/DBN/T38ME3qAAAAAAAAAAAAAAAAAAAA"],["a",9.8,"AAAAAAAAAAAAAAAAAAAAA3q6lRCO6En/skZlav/lff2Z7+Xv5Rbv5o3+3J37AAAAAAAAAAAAAAAAAAAA"],["a",9.0,"AAAAAAAAAAAAAAAAAAAAJZq7liDvtlr/xFdmi+/ovuua7+n/tCfv6s7+26zuAAAAAAAAAAAAAAAAAAAA"],["a",10.0,"AAAAAAAAAAAAAAAAAAAAA3q7piJe+Tj/0iZ2av/2XP6Y7/bf9hXv92zv7I37AAAAAAAAAAAAAAAAAAAA"],["v",10.5,"AAAAAAAAAAAAAAAAAAAAZ3dAJndN/kAa5gbvsl6hAY/6zTAAK//nADAD36IAAAAAAAAAAAAAAAAAAAAA"],["v",10.0,"AAAAAAAAAAAAAAAAAAAAZmZAFWZu/zAI+gj/sj7SAK/4v1AALP/5ABAD78IAAAAREAAAAAAAAAAAAAAA"],["v",11.0,"AAAAAAAAAAAAAAAAAAAAaIdAN3Ys/VAs0wXfoo5gAX/r2iAAKv/VADAEz4EAAAAAAAAAAAAAAAAAAAAA"],["B",11.8,"AAAAAAC93d3KUI/oNc/lj+cBn+aP+4vukY/8md/Wj+gAPP6P6BFt/n//7/6kAAAAAAAAAAAAAAAAAAAA"],["B",11.0,"AAAAAADd3d3bcd/oJc/63+cBn/vf+4vvst/8ic/q3+gAK//f6BFt/8//7/62AAAAAAAAAAAAAAAAAAAA"],["B",12.0,"AAAAAAC93d3bYF/6JM/2XvkRn/de/IrukV78ic/XXvkQK/9e+hFt/l7/7/6kAAAAAAAAAAAAAAAAAAAA"],["i",4.0,"ERIzMiJ4vu/+3TNomZhmVWZ4iJm73//+7ni+//7ueL7//u54vv/+7net7u27AAAAAAAAAAAAAAAAAAAA"],["i",4.0,"ESMzIhHM3//sqVaJqYZDZmd4mIju///9zMzf//3MzN///czM3//9zLze7tuHAAAAAAAAAAAAAAAAAAAA"],["i",4.0,"ESMzIhHM3//sqVaJqYZDZmd4mIju///9zMzf//3MzN///czM3//9zLze7tuHAAAAAAAAAAAAAAAAAAAA"],["l",6.5,"AAAAAACavMphAFr//HIASe/8cgBJ7/xyAEnv/HIASe/8cgA47/2TERSd7/7KAAAAAAAAAAAAAAAAAAAA"],["l",6.0,"AAAAAACazMyUIFn//7UgOP//tSE4//+1IDj//7UgOP//tSAX///HMQOL7v/cAAAAAAAAAAAAAAAAAAAA"],["l",7.0,"AAAAAACKzNpBACnv+0EAGO/7QQAY7/tBABjv+0EAGO/7QQAY7/2DEQN97/24AAAAAAAAAAAAAAAAAAAA"],["c",10.0,"AAAAAAAAAAAAAAAAAAAAAUZ3djBc/qiu6d/nABfb7+QAAAC//FECVijO/u2kAAAAAAAAAAAAAAAAAAAA"],["c",10.0,"AAAAAAAAAAAAAAAAAAAAAUd3djBd/pee+t/2AAfM//MAAAC//FESZxjO/+2kAAAAAAAAAAAAAAAAAAAA"],["c",10.0,"AAAAAAAAAAAAAAAAAAAAAUd3djBd/pee+t/2AAfM//MAAAC//FESZxjO/+2kAAAAAAAAAAAAAAAAAAAA"],["F",10.0,"AAAAAAC93d3d3X/+YiI1f/5AAAB//9zMx3//czMyf/5AAAB//kAAAG7GAAAAAAAAAAAAAAAAAAAAAAAA"],["g",11.0,"AAAAAAAAAAAAAAAAAAAQBIq7mbF/6Vv/gL/WGO+gTfyd/ECf7cuEEH/////V3UASfvvugzSO+Ciruqgw"],["w",16.0,"AAAAAAAAAAAAAAAAAAAAZ3MDAndv0V9h2S7jz+XkCfza/sEC72PvYAC9ELwQAAAAAAAAAAAAAAAAAAAA"],["w",16.0,"AAAAAAAAAAAAAAAAAAAAeHIEAnd/wG9S6C7i39bjCvzK/sAD/1T/QAC7EcsAAAAAAAAAAAAAAAAAAAAA"],["w",16.0,"AAAAAAAAAAAAAAAAAAAAeHIEAnd/wG9S6C7i39bjCvzK/sAD/1T/QAC7EcsAAAAAAAAAAAAAAAAAAAAA"],["R",13.0,"AAAAAAC8zMylAJ/lSv5gn+MG/4Gf6Iz+YJ/87/YAn+NN+yCf4wj+gZ6AAY3pEQAAAREAAAAAAAAAAAAA"],["d",10.0,"AAAAAAAAAAKbzAAAAH7+A4q6rv5+/Xav/t/3AF7+7+YAXv6/+hBu/inf7u/+AAAAAAAAAAAAAAAAAAAA"],["d",10.0,"AAAAAAAAAAKLuwAAAG//Ammpn/9u/oav/9/4AE7/7/YATv+/+hBO/xrv7e//ABEREREAAAAAAAAAAAAA"],["d",10.0,"AAAAAAAAAAKLuwAAAG//Ammpn/9u/oav/9/4AE7/7/YATv+/+hBO/xrv7e//ABEREREAAAAAAAAAAAAA"],["G",14.0,"AAAAAAABa93boyv9Y0vmn/UAAYXf0QAREd/RAZ7sn/QATvc9/EFO9wOt//6zAAAAAAAAAAAAAAAAAAAA"],["G",14.0,"AAAAAAABWt3ctBr+c0n4f/YAAHa/8gAREb/yAH7tf/YALvks/VE++QKd7/7EAAAAAAAAAAAAAAAAAAAA"],["G",14.0,"AAAAAAABWt3ctBr+c0n4f/YAAHa/8gAREb/yAH7tf/YALvks/VE++QKd7/7EAAAAAAAAAAAAAAAAAAAA"],["f",10.0,"AAACIgAAF969xQCP+Aa5m+/8u5Iz7/czIADf9QAAAN/1AAAA3/UAAADfwwAAAEMAAAAAAAAAAAAAAAAA"],["L",11.0,"AAAAAADN2iAAAH/7MAAAb/swAABv+zAAAG/7MAAAb/swAABv/DEREW7////pAAAAAAAAAAAAAAAAAAAA"],["A",13.0,"AAAAAAAAAe4gAAAI34AAAB1c4QAAexr3AAHHWfwQBbZm7lAZUAB/ka/FBc/qAAAAAAAAAAAAAAAAAAAA"],["B",10.0,"AAAAAACv/7vccQ3+EF/6Df4QT/oN/4nucQ3+M27oDf4QDP8N/hAd/q//u92TAAAAAAAAAAAAAAAAAAAA"],["C",10.0,"AAAAAAABfMmd6S36EALtr/MAACHv4QAAAO/hAAAAv/QAAAAt/TAAKAF87d3YAAAAAAAAAAAAAAAAAAAA"],["D",12.0,"AAAAAABc/rvZMAX9EE3kBf0QCPwF/RAH7gX9EAf+Bf0QGPsF/RBd0lv+vNkgAAAAAAAAAAAAAAAAAAAA"],["E",10.0,"AAAAAABa/+qr7AHvsAB8AO+wAAEA79iIYADvwiIgAO+wAAEB77AAHVr/6qrPAAAAAAAAAAAAAAAAAAAA"],["F",9.0,"AAAAAACu/8ur3wv+cAA9C/5wAAEL/5REMQv/p3dhC/5wAAAL/nAAAK7/ymAAAAAAAAAAAAAAAAAAAAAA"],["G",11.0,"AAAAAAACjLm9si3WAArkz7EAARDvoAAAAO+gBKu7z7EATfY+1gA89AKcua3DAAAAAAAAAAAAAAAAAAAA"],["H",13.0,"AAAAAAC/+Tfvxi7QAL9wLtAAv3Au6IjfcC7SIs9wLtAAv3Au0AC/cL/5N+/GAAAAAAAAAAAAAAAAAAAA"],["I",6.0,"AAAAAACs///adQbu/oAABt7+gAAG3v6AAAbe/oAABt7+gAAG7v6AAKz//9p1AAAAAAAAAAAAAAAAAAAA"],["J",7.0,"AAAAAAAVrf/8lgAo3+UQACjf5BAAKN/kEAAo3+QQACjf5BAAKN/kEAAo3+QQACnf5AATfvyCAGd3UgAA"],["K",12.0,"AAAAAACv/GTfxC7kArgQLuQ7YAAu6esQAC7774AALuRf5gAu5Af9QK/8YX3pAAAAAAAAAAAAAAAAAAAA"],["L",10.0,"AAAAAABa/+kgAAHvsAAAAO+wAAAA77AAAADvsAAAAO+wAAUB77AAHVr/6qrfAAAAAAAAAAAAAAAAAAAA"],["M",15.0,"AAAAAAC/9AA++zz5AH7jOd4QvOM5b2Sr4zk+u0rjORv8CuM5B/YL475x0077AAAAAAAAAAAAAAAAAAAA"],["N",13.0,"AAAAAAC/0gCN2C79IAZwK7+yBnAqKvkGcCohv4ZwKiAs/HArIAPvcL6hAD5wAAAAAAAAAAAAAAAAAAAA"],["O",12.0,"AAAAAAADrKrKMD7TAD3jv5EAGfvvcAAH/u9wAAf+v5EAGfs+0wA90wOsqsowAAAAAAAAAAAAAAAAAAAA"],["P",9.0,"AAAAAACu/8vdlAz+YEv/DP5gKf8M/mBM/gz+y8tyDP5hAAAM/mAAAK7/yVAAAAAAAAAAAAAAAAAAAAAA"],["Q",12.0,"AAAAAAADrKrKMD7TADzjv5EAGPvvcAAH/u9wAAj+v5EAGfs+1ABN0wOtqtkwAALfkAAAAH/VEAAAA3dQ"],["R",12.0,"AAAAAABs/rzZIAX8Ea+ABfwQj5EF/TTcMAX+n9QABfwX+iAF/BG/cGz/ojvrAAAAAAAAAAAAAAAAAAAA"],["S",8.0,"AAAAAAAou5vdpO6SAGzI/8cgERB8/+yVIAFHvv/ZZCABa//9YAAp7ZzcmstyAAAAAAAAAAAAAAAAAAAA"],["T",11.0,"AAAAAADOvP/L69UF7lB8IQXuQBIABe5AAAAF7kAAAAXuQAAABe5QAAFc/7UAAAAAAAAAAAAAAAAAAAAA"],["U",13.0,"AAAAAACN/nGN1wf6AAZwB/oABnAH+gAGcAf6AAZwB/oABnAG7RAKYAGN28gQAAAAAAAAAAAAAAAAAAAA"],["V",12.0,"AAAAAACu/HBs6Rj4EBhwBO0gOjABr2BoEABu0aUAACv3oQAACP5gAAAC3RAAAAAAAAAAAAAAAAAAAAAA"],["W",19.0,"AAAAAADPwB4G6y9gXxCxDqDPQLAJ0e6xgAXimPVQAvgh/DAA7gDuEACtALwAAAAAAAAAAAAAAAAAAAAA"],["X",13.0,"AAAAAABd/5F+1QPfcCwwAF/WxAAABv9AAAAF77EAAGw7+QAFwQPuYJ7mBu/pAAAAAAAAAAAAAAAAAAAA"],["Y",12.0,"AAAAAACv/oF9+hj7EBiBAr9gSiAAXuOWAAAJ/JEAAATuQAAAA+5AAABc/8UAAAAAAAAAAAAAAAAAAAAA"],["Z",10.0,"AAAAAADfuqvv+9kABe/BQgBe/BAABe/BAABe/BAABe/BABVe/BAAX+/7qqvvAAAAAAAAAAAAAAAAAAAA"],["a",8.0,"AAAAAAAAAAAAAAAAAAAASu2r3HE4pgK/xBRoiN/F3tgjv8X/pBTPxZ3tp77sAAAAAAAAAAAAAAAAAAAA"],["b",10.0,"Z3cgAAAX/zAAAAT/MSIABP+Kz9QE/4AL/gT/QAb/BP9ABv8E/5AL/nzse8/DAAAAAAAAAAAAAAAAAAAA"],["c",7.0,"AAAAAAAAAAAAAAAAAAAAJr66vdve60Aa3f/XIAAA/9cgAADe7FAAJCa+3Ly6AAAAAAAAAAAAAAAAAAAA"],["d",10.0,"AABndyAAACf/QAASE/9APPuo/0DvsAn/QP9gBP9A/2AE/0DvsAn/QDz8t87HAAAAAAAAAAAAAAAAAAAA"],["e",8.0,"AAAAAAAAAAAAAAAAAAAAF8253ZPO2ABs/v/rmb3//8cRERG+6iABNha+7LylAAAAAAAAAAAAAAAAAAAA"],["f",8.0,"AAJnd2QAbedYyRKf5SEQad/7p0ABj+UQAAGP5RAAAY/lEAABn+UQAHvv/aUQAAAAAAAAAAAAAAAAAAAA"],["g",10.0,"AAAAAAAAAAAAAAACIgN0Bd2c3Jse9gP/MB33BP8wA868tQAJ5CIhAAfv//6xnpVVbfbfYRFO0hZ3d3UQ"],["h",12.0,"Z3UAAAAp+hAAAAb6EiAABvu9+zAG/SG/YAb6EZ9wBvoRn3AG+xGfcH3+kZ/WAAAAAAAAAAAAAAAAAAAA"],["i",6.0,"ASV3UQACWt2TEBERERAAac7uoxACSv+kEAFK/6QQAUr/pBACS/+0IHne/+2nAAAAAAAAAAAAAAAAAAAA"],["j",5.0,"AAJXdkMAFJzchgARERERJIve7agABL79qAAEvv2oAAS+/agABL79qAAEvv2oAAS+/ZcSWN/rUmd3dTEA"],["k",11.0,"Z3YQAAAo+yAAAAX7IBEQBfs1zqIF+ze0AAX8rnEABf7O5QAF+zjuQGz+pI7pAAAAAAAAAAAAAAAAAAAA"],["l",6.0,"Znd3UhAUfP+kEAFK/6QQAUr/pBABSv+kEAFK/6QQAUr/pBACS/+0IHne/+2nAAAAAAAAAAAAAAAAAAAA"],["m",17.0,"AAAAAAAAAAAAAAAAAAAAbpz4v6Afse8Y8h+AzgbyH3DOBvIfgM4G8p/kz1b5AAAAAAAAAAAAAAAAAAAA"],["n",12.0,"AAAAAAAAAAAAAAAAAAAAXOq9+zAG/SG/YAb6EZ9wBvoRn3AG+hGfcH3+kZ/WAAAAAAAAAAAAAAAAAAAA"],["o",9.0,"AAAAAAAAAAAAAAAAAAAAGMyqzIG+5QBd7P/EAEv//8QAS/++5QBe6xfMqsxxAAAAAAAAAAAAAAAAAAAA"],["p",10.0,"AAAAAAAAAAAAAAAAAAAAbP2Kz8MF/3AM/QX/MAf/Bf8wB/8F/3AM/QX/is7DBf8hIQAH/0AAAFd3dQAA"],["q",10.0,"AAAAAAAAAAAAAAAAAAAATPyn38fvoAn/QP9gBP9A/2AE/0DvsAn/QDzsqP9AABED/0AAAAX/UAAAZ3d2"],["r",9.0,"AAAAAAAAAAAAAAAAAAAAW+6p3+oDz9Y3pQPPowAAA8+jAAADz6MAAHzv62EAAAAAAAAAAAAAAAAAAAAA"],["s",6.0,"AAAAAAAAAAAAAAAAAAAAm9qJvsr+xhA4d93/7KdCE1ec7+7pIQBc783bmr2nAAAAAAAAAAAAAAAAAAAA"],["t",5.0,"AAAAAAAAE2YxABSM7HMhvO/+yqlXz/xiEFfP/GIQV8/8YhBHz/x0EBOc7+7cAAAAAAAAAAAAAAAAAAAA"],["u",11.0,"AAAAAAAAAAAAAAAAAAAAXfxFz/MF/EBd8wX8QF3zBfxAXfME/WGO8wGe7IzrAAAAAAAAAAAAAAAAAAAA"],["v",11.0,"AAAAAAAAAAAAAAAAAAAArv2DbekG/EAbYALPgVsgAF/FpgAAKvyiAAAF7mAAAAAAAAAAAAAAAAAAAAAA"],["w",15.0,"AAAAAAAAAAAAAAAAAAAAr9M9F+otsH9QsQvSzqOgBuea2lAB/jX9AAC8AekAAAAAAAAAAAAAAAAAAAAA"],["x",11.0,"AAAAAAAAAAAAAAAAAAAAXP/Gv7MBn6OXEAAY/nEAABjOwwAClxftMI3qWe/pAAAAAAAAAAAAAAAAAAAA"],["y",10.0,"AAAAAAAAAAAAAAAAAAAAv/+QnvkJ/hANgAHvgE0QAF/zxQAAC/zAAAAC70AAAAHqAAABXNEAAEd2EAAA"],["z",8.0,"AAAAAAAAAAAAAAAAAAAAG9uq3/4oUBfftAADnukgAEr+YgAGz9QQOo3+y6vPAAAAAAAAAAAAAAAAAAAA"],["A",12.0,"AAAAAAAAAt0QAAAI/nAAACnPsQAAdT/mAAKDC/kQBcqb/kAYMAG/ka1hAs/qAAAAAAAAAAAAAAAAAAAA"],["B",11.0,"AAAAAACu/avccR36EG32HfoQbfUd/ZvtYB36En7oHfoQG/8d+hA8/q79q92SAAAAAAAAAAAAAAAAAAAA"],["C",10.0,"AAAAAAADnbiLyF74AACO7+EAABf/0AAAAP/QAAAA7+EAABRv9wAAnQOuuIuhAAAAAAAAAAAAAAAAAAAA"],["D",11.0,"AAAAAACu/avJMB75AF32HvkAC/8e+QAJ/x75AAn/HvkAC/8e+QBd96/9q8pAAAAAAAAAAAAAAAAAAAAA"],["E",10.0,"AAAAAACu/8u7vg3/IAAcDf8gCSAN/6quMA3/MR0wDf8gAQAN/yAAC67/u7u+AAAAAAAAAAAAAAAAAAAA"],["F",10.0,"AAAAAACu/7u7zA3/EAA7Df8QGhAN/6quEA3/IS0QDf8QAQAN/xAAAK7/qQAAAAAAAAAAAAAAAAAAAAAA"],["G",11.0,"AAAAAAAEraico2/VAALG77EAAFP/oAAAAP+gAXq577EACv1v1QAK/QS9qJy2AAAAAAAAAAAAAAAAAAAA"],["H",13.0,"AAAAAACu+lWv6i7yAC/SLvIAL9Iu+pmv0i70EU/SLvIAL9Iu8gAv0q76Va/qAAAAAAAAAAAAAAAAAAAA"],["I",5.0,"AAAAAACr3v/tugSu/+tABK7/60AErv/rQASu/+tABK7/60AErv/rQKvf//26AAAAAAAAAAAAAAAAAAAA"],["J",8.0,"AAAAAAAASb7+2gABTv6QAAFO/pAAAU7+kAABTv6QAAFO/pAAAU7+kAABTv6QUgFO/YDbiM7YIBNWUxAA"],["K",13.0,"AAAAAACu+jK9kS7xBbIALvF4EAAu++UAAC74/kAALvF+5QAu8Rj+UK/6MI/qAAAAAAAAAAAAAAAAAAAA"],["L",10.0,"AAAAAACu/6cAAA3/IAAADf8gAAAN/yAAAA3/IAAADf8gAAEN/yAAS67/u7vLAAAAAAAAAAAAAAAAAAAA"],["M",15.0,"AAAAAAC/0gA+6032AG7jRv0BrONEr0Zr40ROyhvjRBz2C+NEB8IL47tAAG77AAAAAAAAAAAAAAAAAAAA"],["N",12.0,"AAAAAACuxAAo2i79MAGiLM/jAaIqTP1BoioT39WiKhAt/dIqEALP4q2CADziAAAAAAAAAAAAAAAAAAAA"],["O",12.0,"AAAAAAAEvJnKQG7TAE3l75EAGf3/gAAI//+AAAj/75EAGf5v0wBN5QW8iMtAAAAAAAAAAAAAAAAAAAAA"],["P",11.0,"AAAAAACu/azrYBz7IZ/2HPsgfvkc+yO/4xz9qqcgHPsgAAAc+yAAAK79pQAAAAAAAAAAAAAAAAAAAAAA"],["Q",12.0,"AAAAAAAEvJnKQG7TAE3l75EAGf3/gAAI//+AAAj/75EAGf5v0wBN5QW8iMtAAAEstiAAAAGdYAAAAAAA"],["R",12.0,"AAAAAACu+63HEB71A+9QHvUB72Ae90nqIB75r8MAHvUK+iAe9QLvYK/7UG/pAAAAAAAAAAAAAAAAAAAA"],["S",9.0,"AAAAAAAYyoistM5hAAS278cxABGu//7KYQSL3//rQQACbP/ZIAAn/Z3JiK2TAAAAAAAAAAAAAAAAAAAA"],["T",12.0,"AAAAAADMvO7LvbIF7mAsEAXuYAEABe5gAAAF7mAAAAXuYAAABe5gAABb/8UAAAAAAAAAAAAAAAAAAAAA"],["U",13.0,"AAAAAACu+kBLxz7xAARwPvEABHA+8QAEcD7xAARwLvIABHAb+AAIUATPyrcQAAAAAAAAAAAAAAAAAAAA"],["V",12.0,"AAAAAACu/CAW2hn7EAOBBO8wB1ABr7A4IABu81cAABv8kwAAB++QAAAB3iAAAAAAAAAAAAAAAAAAAAAA"],["W",18.0,"AAAAAAC/sT8gqz+Qj4CCHuCewLAL8XrgcAX1ZvJAAv00+yAB/gH/AADaAMsAAAAAAAAAAAAAAAAAAAAA"],["X",12.0,"AAAAAACu/XGNswbvUFgQAZ/mogAAK/5AAAAH76EAAEle+BACkwb+UIzECO/pAAAAAAAAAAAAAAAAAAAA"],["Y",12.0,"AAAAAACu/YAY2Qf+QBdgAq/SSBAATfyjAAAH74AAAAXucAAABe5wAABb/8YAAAAAAAAAAAAAAAAAAAAA"],["Z",9.0,"AAAAAADru7vP/8IABL/qAABc/oAABt/XAAB9/WAACO/FAACu/FAAF//8u7u9AAAAAAAAAAAAAAAAAAAA"],["a",9.0,"AAAAAAAAAAAAAAAAAAAAeqvLcwCUEDn8MBV4jP1g77Q4/WD/cin9YM7sm+62AAAAAAAAAAAAAAAAAAAA"],["b",10.0,"RVUQAAA6/zAAAAf/MAAAB/96y4EH/5E+/Af/QAz/B/8wC/8H/2Ad/mvuqs/EAAAAAAAAAAAAAAAAAAAA"],["c",7.0,"AAAAAAAAAAAAAAAAAAAAFIvLqpjO7VABfv/YMAAS/9gwAADv60AAWzjOuHmXAAAAAAAAAAAAAAAAAAAA"],["d",10.0,"AAAlVSAAACf/cAAAA/9wGLyn/3DP4xn/cP/ABP9w/7AD/3Dv0Qf/cEz8qu62AAAAAAAAAAAAAAAAAAAA"],["e",8.0,"AAAAAAAAAAAAAAAAAAAABIu7uEC+6RGu2f/ZM67//+t3d3fv6QACWTndp4mTAAAAAAAAAAAAAAAAAAAA"],["f",7.0,"ABJFVTIWv+pXrTn/tgARrf/bl0BK/7YQADr/tgAAOv+2AAA6/7YAAL3/3JMQAAAAAAAAAAAAAAAAAAAA"],["g",10.0,"AAAAAAAAAAAAAAAAAAAAGM2mqqbP4xn/cP/ABP9w/7AD/3Dv0Qf/cEz8qv9wMRIU/1CcQ0z5ABRndSAA"],["h",10.0,"VVEAAACP8wAAAF/zAAAAX/WcxwBf+SX/QF/zAv9wX/MB/3Bf8wL/cL/6Kv/GAAAAAAAAAAAAAAAAAAAA"],["i",5.0,"ATRDEAB53/xzECSKlzEAmaqpYxBHz/2FIEfP/YUgR8/9hSBHz/2FILzv/tp2AAAAAAAAAAAAAAAAAAAA"],["j",6.0,"AAASRCAAAlz/uAAAJ5pjARaaqpgAAUz/3AAAPP/cAAA8/9wAADz/3AAAPP/cAAA8/9zZVX3/pkV3dkIQ"],["k",10.0,"VVEAAACP9AAAAF/0AAAAX/QEqpFf9AaiEF/2viAAX/q/0gBf9Br9ML/7KP/pAAAAAAAAAAAAAAAAAAAA"],["l",5.0,"VVVVMhCJ3/2FIEfP/YUgR8/9hSBHz/2FIEfP/YUgR8/9hSBHz/2FILzv/tp2AAAAAAAAAAAAAAAAAAAA"],["m",15.0,"AAAAAAAAAAAAAAAAAAAAqm2zrVCPdfw8wX8i+AvSfyL4C9J/IvgL0s+I/F7oAAAAAAAAAAAAAAAAAAAA"],["n",10.0,"AAAAAAAAAAAAAAAAAAAAqqSt1wBf+SX/QF/zAv9wX/MB/3Bf8wL/cL/6Kv/GAAAAAAAAAAAAAAAAAAAA"],["o",8.0,"AAAAAAAAAAAAAAAAAAAABIu7uEC+2ACe6//GAGz//7UAbP/v1wCN/jjMiMyDAAAAAAAAAAAAAAAAAAAA"],["p",10.0,"AAAAAAAAAAAAAAAAAAAAaqpq3IEH/5E+/Af/QAz/B/8wC/8H/2Ad/gf/qs/EB/8xIQBK/4MAAEZmYwAA"],["q",10.0,"AAAAAAAAAAAAAAAAAAAAGM2mqqbP4xn/cP/ABP9w/7AD/3Dv0Qf/cEz8qv9wABIT/3AAADj/pAAANmZk"],["r",8.0,"AAAAAAAAAAAAAAAAAAAAaaqkjNwEv+tDbQSv5BAABK/TAAAEr9MAAFrf62IAAAAAAAAAAAAAAAAAAAAA"],["s",7.0,"AAAAAAAAAAAAAAAAAAAAWLy7qpj/xRADfP/+yoYxRqze/+2UAAOd/+ynec24AAAAAAAAAAAAAAAAAAAA"],["t",7.0,"AAAAAAACR3UQAASf+hAAad/9qWIEr/ohAASf+hAABJ/6EAAEn/oRNQJd7ZqYAAAAAAAAAAAAAAAAAAAA"],["u",10.0,"AAAAAAAAAAAAAAAAAAAAV3cRd3IJ/xBP9Aj/EE/0CP8QT/QH/yB/9AHP2p7qAAAAAAAAAAAAAAAAAAAA"],["v",10.0,"AAAAAAAAAAAAAAAAAAAAZ3dQFnYb/iAFsQPvoB0gAJ/0eAAAHv3RAAAG/2AAAAAAAAAAAAAAAAAAAAAA"],["w",14.0,"AAAAAAAAAAAAAAAAAAAAd3MXMXY+4X9wcxv0vsCBCPx59nAD/jT/IADcEswAAAAAAAAAAAAAAAAAAAAA"],["x",9.0,"AAAAAAAAAAAAAAAAAAAAZ3dkR3QX36RaIABt/pIAACr/ogACln37IK3FbP/ZAAAAAAAAAAAAAAAAAAAA"],["y",10.0,"AAAAAAAAAAAAAAAAAAAAZ3dgFnYa/0AFoQHv0RwgAG/3iAAADP/RAAAC71AAAACcAAAMVMMAAAR3IAAA"],["z",7.0,"AAAAAAAAAAAAAAAAAAAAd2Znd3elAEn/7AAmz/xxBJ79owCM/8cAJP//upmsAAAAAAAAAAAAAAAAAAAA"],["A",12.0,"AAAAAAAAAd0QAAAG73AAABt/wgAAayznAAGoNvsgBNqa32AagQBvwc/kAc/9AAAAAAAAAAAAAAAAAAAA"],["B",10.0,"AAAAAADP/8zrYA3+EG/3Df0AX/cN/njsUA3+VX7pDf0ABv8N/QAa/8//zN6kAAAAAAAAAAAAAAAAAAAA"],["C",12.0,"AAAAAAACjcq84z3VABfTz4EAAWH+YAAAAP5gAAAA74EAAABe5hACmASu28xhAAAAAAAAAAAAAAAAAAAA"],["D",12.0,"AAAAAADf/s3HIC31AW3THeUAB/0d5QAF7x3lAAXfHeUAB+wt5QBdw8/9zLcQAAAAAAAAAAAAAAAAAAAA"],["E",9.0,"AAAAAADf/+zO/Rv9YAKdC/1RNiQL/qm7EAv+hqsQC/1QIxYc/VABXs7/3d7/AAAAAAAAAAAAAAAAAAAA"],["F",10.0,"AAAAAADf/+zO+gv/MAHKC/8gQiIL/2XoAAv/mfgAC/8gZAAL/yAAAL//2gAAAAAAAAAAAAAAAAAAAAAA"],["G",13.0,"AAAAAAAEvardgE6xABuA3kAAA0D9MAAAAP0wAb3a71AAHdJv0gAdwQXOy8uBAAAAAAAAAAAAAAAAAAAA"],["H",13.0,"AAAAAADO6xPO6y3hAB7SLeEAHtIt92Z/0i33Zn/SLeEAHtIu4QAe0s/8E8/8AAAAAAAAAAAAAAAAAAAA"],["I",5.0,"AAAAAADN7u7tyxS+/sgwFL7+yDAUvv7IMBS+/sgwFL7+yDAUvv7IMM3v/+7cAAAAAAAAAAAAAAAAAAAA"],["J",8.0,"AAAAAAAAJ97uyAABTvpAAAFO+jAAAU76MAABTvowAAFO+jCcpU74EI3szYMAAAAAAAAAAAAAAAAAAAAA"],["K",12.0,"AAAAAADO7CXesi3kA8UAHeQtcAAd+ssQAB3674EAHeQ+5xAu5ATucd/9IE38AAAAAAAAAAAAAAAAAAAA"],["L",10.0,"AAAAAADO7rEAAB78AAAAHvwAAAAe/AAAAB78AAAAHvwAAGge/AAC28/+3d/7AAAAAAAAAAAAAAAAAAAA"],["M",16.0,"AAAAAADOoAAM7E/hAE/zTekAvPNMvhLX9ExvRnb0TC6rJvRMCPsG9M5y5xzsAAAAAAAAAAAAAAAAAAAA"],["N",12.0,"AAAAAADOogA77Rz7IAPEG+/CA8Mbiv0zwxtxr8bDG3AJ/uMccAGP877VABjjAAAAAAAAAAAAAAAAAAAA"],["O",12.0,"AAAAAAADnLvaMD2zAEzk3nAAB+39UAAF3/1QAATf7nAABu1vwwAr5AXNqctAAAAAAAAAAAAAAAAAAAAA"],["P",11.0,"AAAAAADO/szaQBz6EG71HPoQPPoc+hB+9Rz9rNtAHPoiEAAd+hAAAM/+owAAAAAAAAAAAAAAAAAAAAAA"],["Q",14.0,"AAAAAAAEvL2zAE6hAb9Q3hAAX7H9AAAv0v0AAC/S7iAAT7FvsQGfUAbsm8QAABJJ6zAAAAB/1gAAAAN3"],["R",12.0,"AAAAAADf/c3HEC7lAa9wLuQAf6Eu5QPOUC793rMALuVf5gAu5Qb9UN/9cY75AAAAAAAAAAAAAAAAAAAA"],["S",9.0,"AAAAAABK3KrN2O9yACfZ79cgAmRt/+yVEAFZ3v/XdBACa//dUQAW/t3cqb20AAAAAAAAAAAAAAAAAAAA"],["T",12.0,"AAAAAAC/3f/N+7kU7jGbZATuMEYABO4wAAAE7jAAAATuMAAABO4wAABM/8UAAAAAAAAAAAAAAAAAAAAA"],["U",13.0,"AAAAAADe6QB96E+wAAiRT7AACJFPsAAIkU+wAAiRP7AACYAc4gAtUATOqtcAAAAAAAAAAAAAAAAAAAAA"],["V",13.0,"AAAAAAC+7VAc7Bv4AAahBu4gDFACz4BbEABvw9YAAAz70QAAA+9gAAAAnBAAAAAAAAAAAAAAAAAAAAAA"],["W",19.0,"AAAAAADOwD4D7D9wnxDCDrDvMbAJ0d6UYAXkaukwAvsS/RAA3gDrAABrAMUAAAAAAAAAAAAAAAAAAAAA"],["X",13.0,"AAAAAACe7oG+5Rn+MIxAAa/K0gAAGv8wAAAE79IAAF56/DAF1gHPsl/qBO/+AAAAAAAAAAAAAAAAAAAA"],["Y",12.0,"AAAAAAC+7WBN7Bv5EBmRBN9QWzAAbuW2AAAI/qEAAAHfcAAAAd9wAAAq/+YAAAAAAAAAAAAAAAAAAAAA"],["Z",9.0,"AAAAAAD/7Mzf//cgA5/pYQBL/XAABc/FAABt+0AACN+TABeu6CACf//tzM7/AAAAAAAAAAAAAAAAAAAA"],["a",9.0,"AAAAAAAAAAAAAAAAAAAAOM3tlADvcjr8MEZFe/1QneuL/VD/gjn9UM7tzO7IAAAAAAAAAAAAAAAAAAAA"],["b",10.0,"RXcAAACN/QAAAAz9AAAADP6M3IIM/lNu/Qz9AAf/DP0ABv8M/hAb/QvMys6iAAAAAAAAAAAAAAAAAAAA"],["c",8.0,"AAAAAAAAAAAAAAAAAAAAAmrN24SN6iFK//+0ABR3/7UAAADv6iABNzjO7d3IAAAAAAAAAAAAAAAAAAAA"],["d",9.0,"AAATVnMAACa/5wAAAW/nBZzM3+eu1RF/5/9yAW/n/3EBb+f/xBKP51zu3M7sAAAAAAAAAAAAAAAAAAAA"],["e",8.0,"AAAAAAAAAAAAAAAAAAAABIvdyVGt2CFr7P/su83u/6QRERHv2SABSDne7d22AAAAAAAAAAAAAAAAAAAA"],["f",7.0,"ABRnd2QFv8ls7RjvpQERvf/cp0Ba/8hDEBn/pQAAGf+lAAAp/6UAAM3u7JIAAAAAAAAAAAAAAAAAAAAA"],["g",10.0,"AAAAAAAAAAAAAAAAACr7F8zLxXXPoRv8EO+ACP4QfuZt5gCNiHUQAO/LupYQjpmr78D9EABfwJ3su7cQ"],["h",11.0,"NWUAAABr+hAAAAb6EAAABvyc2SAG/FXPgAb6EJ+xBvoQn7EH+hCfsW3tdt7pAAAAAAAAAAAAAAAAAAAA"],["i",4.0,"EkZ3ZCFWrv/qZQAjMzIQeImruWVnrv/rhyON/+uHI43/64ckjf/rh83e7u7dAAAAAAAAAAAAAAAAAAAA"],["j",6.0,"AAATV1QAACnf2wAAASQhABR4m6kAA3zvywAAOu/LAAA678sAADrvywAAOu/LAAA678p3hDrvlM38vKYw"],["k",11.0,"NWUQAABa+yAAAAX7IAAABfslqqMF+yXJMAX9rGEABf2+xAAG+zjuUG7+kn76AAAAAAAAAAAAAAAAAAAA"],["l",5.0,"M0VmdkNWi9/9hgEmz/2GASbP/YYBJs/9hgEmz/2GASbP/YYBN8/9hle97u7dAAAAAAAAAAAAAAAAAAAA"],["m",16.0,"AAAAAAAAAAAAAAAAAAAAjJ7WznCfdew74m8x2wjjbzHbCONvMdsI49+2/l36AAAAAAAAAAAAAAAAAAAA"],["n",10.0,"AAAAAAAAAAAAAAAAAAAAecmd/FBv+0O/4h/4AF/zH/gAX/Mv+ABf88/9dN/8AAAAAAAAAAAAAAAAAAAA"],["o",8.0,"AAAAAAAAAAAAAAAAAAAABIvduEC+xxKe6v+BAEr//4EAKf/vtQBb7UndqtyCAAAAAAAAAAAAAAAAAAAA"],["p",9.0,"AAAAAAAAAAAAAAAAAAAAecmt7YKO+lR9/U33ECf/TfcQFv9N9xA6/U39qs2STfgyIQBd9xAAAO/+kwAA"],["q",10.0,"AAAAAAAAAAAAAAAAAAAABa3dq6Cv0xPvwP9gAN/A/2AA38DvwgLvwF3+3O/AACMh38AAAAHvwAAALP/r"],["r",8.0,"AAAAAAAAAAAAAAAAAAAAeKt3vtls/9d6yRv9cQAAG/1xAAAr/XEAAM7+2TAAAAAAAAAAAAAAAAAAAAAA"],["s",7.0,"AAAAAAAAAAAAAAAAAAAAR73cu7rusxE6zO/+uXVDNpzv/9zYMBJc7+7bqa3bAAAAAAAAAAAAAAAAAAAA"],["t",8.0,"AAAAAAAAAAAAAAFb5hAAfO/8uFA3z+hTIAS/5hAABL/mEAAEr+ciNAF9/9ylAAAAAAAAAAAAAAAAAAAA"],["u",10.0,"AAAAAAAAAAAAAAAAAAAAV3cBZ3Jb/gFv9Qj+AB/1CP4AH/UG/yBP9QHP7K7sAAAAAAAAAAAAAAAAAAAA"],["v",10.0,"AAAAAAAAAAAAAAAAAAAAZ3cwV3c+/hAs0wb/YF4wAJ/j2AAAHf7BAAAD7jAAAAAAAAAAAAAAAAAAAAAA"],["w",15.0,"AAAAAAAAAAAAAAAAAAAAd3FHA3dfsM9BxS3D3qOxCuqbynAD/jf+EADMAekAAAAAAAAAAAAAAAAAAAAA"],["x",10.0,"AAAAAAAAAAAAAAAAAAAAV3cxd3Er/0HMQAGP/ZEAAAr/wgACvDn+UD76B//5AAAAAAAAAAAAAAAAAAAA"],["y",10.0,"AAAAAAAAAAAAAAAAAAAAZ3dQJ3Yt/hAbsQT/gE4gAH/0uAAACv7hAAABz3AAAAB9EAAHk9QAAAv9YAAA"],["z",8.0,"AAAAAAAAAAAAAAAAAAAAd3d3d3fqUjnfxnMlz+ggA578URN8/YICfv/+zM3uAAAAAAAAAAAAAAAAAAAA"],["A",13,"AAEiEAAAF7tiAAFL7qQQAovN2CAFuXrrQRjYae2CSty87rSKcyON2JgwACe4IQAAASEAAAAAAAAAAAAA"],["A",13,"AAAAAAAAB91wAAA+/+IAAY+u+BAD3Dv9MAj2J/9wLP7u/8J+YABv99sgAAfeAAAAAAAAAAAAAAAAAAAA"],["B",11,"IiIiIRC8y7u6c77ZZ77Zvtg0rtq+7Kvdpb7rmc3JvtgyWu2+2VSM7ZzczMynEiIiIhEAAAAAAAAAAAAA"],["B",12,"EiIiIRB6u6qpYnzrZ77HfOlDndd87JrNpHzsqb3HfOlCW+x86lR861rMu7uVEjMzMhEAAAAAAAAAAAAA"],["C",14,"AAEiIRACaaqqgznbdWm1jecgElS+1AAAAb7UAAABjeYQABI663RHhhN6uqpjABIzMhAAAAAAAAAAAAAA"],["C",14,"AAAREBACfO7ssiv9Ujj1j/UAAFPP8QAAAM/xAAAAf/YAABEa/XNH2AFr3dtRAAAAAAAAAAAAAAAAAAAA"],["E",11,"IzMzMzJ83cu6qFzshCIzW+2EMyFb7tuqhFvthDMhW+xzERFb7rmIh0i7u7uoAREREREAAAAAAAAAAAAA"],["E",11,"AAAAAACMzMzMyy3+hDNHLf5gAAAt/9u7tC3+lVVSLf5gAAAt/pRERy3/////AREREREAAAAAAAAAAAAA"],["H",14,"IiEAEhGcpBFKpI3VEW3FjdYjfdWN/Lvf1o3oVY7VjdURbcWN1BFtxXqCAVpyERAAERAAAAAAAAAAAAAA"],["H",14,"AAAAAADN0wBN03/0AF/kf/QAX+R//d3f5H/2M3/kf/QAX+N/8wBf4n2AAF6BAAAAAAAAAAAAAAAAAAAA"],["I",6,"ERERERFoq8y6h2i97tt1V73uymRXve7KZFe97spkV73uymRXve7bdInN3dyYIjMzMyIAAAAAAAAAAAAA"],["I",6,"AAAAAACb7u7uuibO/+1hJs7/7VAmzv/tUCbO/+1QJs7/7VAmzv/tYZvu7u7KAAAAAAAAAAAAAAAAAAAA"]].map(([ch,w,encoded])=>{
  const raw=atob(encoded), shape=new Float32Array(120);
  for(let j=0;j<60;j++){let v=raw.charCodeAt(j); shape[j*2]=(v>>4)/15; shape[j*2+1]=(v&15)/15}
  return {ch,w,shape,capital:ch<'a'};
});
function matchNameWord(ink,energy,left,right) {
  // Jointly choose glyphs and column cuts. Serifs can touch their neighbours.
  const states=[];
  states[left]={word:'',cost:0,max:0};
  const fp=new Float32Array(120);
  for(let i=left;i<right;i++){
    const state=states[i];
    if(!state)continue;
    if(energy[i]<4.5){
      const penalty=Math.max(0,energy[i]-.65)**2*.039;
      if(!states[i+1]||states[i+1].cost>state.cost+penalty)
        states[i+1]={...state,cost:state.cost+penalty};
    }
    const capital=!state.word;
    if(energy[i]<.6)continue;
    for(let end=i+(capital?4:3);end<=Math.min(right,i+(capital?23:20));end++){
      if(energy[end-1]<.55)continue;
      const split=end===right?0:Math.min(energy[end-1],energy[end]);
      if(split>8)continue;
      const width=end-i;
      for(let u=0;u<10;u++){
        const x=Math.max(i,Math.min(end-1,i+(u+.5)*width/10-.5)),lo=x|0,hi=Math.min(end-1,lo+1),t=x-lo;
        for(let v=0;v<12;v++)fp[v*10+u]=(1-t)*ink[lo*12+v]+t*ink[hi*12+v];
      }
      let best=Infinity,letter='';
      for(const g of glyphs){
        if(g.capital!==capital||Math.abs(g.w-width)>Math.max(3,width*.36))continue;
        let sum=.216*(width-g.w)**2;
        const ceiling=best*120;
        for(let start=0;start<120&&sum<ceiling;start+=20){
          for(let k=start;k<start+20;k++)sum+=(g.shape[k]-fp[k])**2;
        }
        if(sum>=ceiling)continue;
        let err=sum/120;
        // The small gap below the dot distinguishes i from l even in
        // compressed captures where both stems share the same width.
        if(g.ch==='i'||g.ch==='l'||g.ch==='t'){
          let cap=0,neck=0,body=0;
          for(let n=0;n<10;n++){
            cap+=fp[10+n]; neck+=fp[20+n]+fp[30+n]; body+=fp[40+n];
          }
          const gap=neck/(cap+body+.1);
          if(g.ch==='i')err+=Math.max(0,gap-.91)*.20;
          else if(cap>1)err+=Math.max(0,.91-gap)*.19;
        }
        // The bowl of b closes at the baseline. The h has two separate feet.
        if(g.ch==='b'||g.ch==='h'){
          const foot=fp[74]+fp[75]+fp[84]+fp[85]+fp[94]+fp[95];
          if(g.ch==='b')err+=Math.max(0,1.3-foot)*.015;
          else err+=Math.max(0,foot-1.55)*.015;
        }
        if(err<best){best=err;letter=g.ch}
      }
      if(!letter)continue;
      const cost=state.cost+best*width+.07+.007*Math.max(0,split-1.35)**2;
      if(!states[end]||states[end].cost>cost)
        states[end]={word:state.word+letter,cost,max:Math.max(state.max,best)};
    }
  }
  return states[right]||{word:'?',cost:10,max:1};
}
// Very small copies can merge adjacent letters. Compare average ink in
// 4×4 blocks for known place names and either suffix independently. None
// of the labels imply a building type, height, modifier or floor shape.
const labels=[["Ashford",81,"E1ERKBEoIRERE1AZwTUtYqlGIjI3oBnDyD2HpbXHuMagSqhcTXeUs9aB1KBBFlcmQ2I3QzFIUBEREREREREREREQ"],["Bank",51,"N3ERERFUEUqWNRNCaEFNxYtce2uBSmrKa0xsoShzZkYlMmIRERERERER"],["Blackwater",118,"N2JSERERYhERERESERERPIiUJRFCpTMxIkNbIyEzPcaUeYl6q1WshY1bW8XZPEuVqZtCrGHaxL1Ka2ShKINHV2OEUnFSUoc4R2JBERERERERERERERERERER"],["Briarwood",109,"N3IRGBERERERERERESYseDMnFjIzQiMlQUUSfC63uW1IxsiIyYe1uHtsLFukHWrVkT6phra3jFwXc0EWN2MxFTMXUVcUdhERERERERERERERERER"],["Brighton",90,"J3IRFxEScRIREREQLXkzJxVS1itiYiQwLreqfVnS2HtbXIrALUyUHU2hxopMTHewGHRBFlnFY0RjdERgEREREUmTEREREREQ"],["Brookfield",113,"J3MRERERFGEUcmERQxJgHmojI2EVNZQ8g2FCdybAHrmafWqWxbocNLicZ6bAHj2GHUukxsscE7mWZ7TAF4RCFHInUjU3ElJ0JzdgEREREREREREREREREREQ"],["Cedarvale",104,"FYURERcRERERERFxERBMJyUhbSZCREJDYdE0EHgRqbh9SNTId4in08tQTDaoaG1q06EuTJfE1jAUcycydydiMRUVVVRWEBEREREREREREREREREQ"],["Crownstone",125,"FHURERERERERERIRERERETwnMyRiQiQ0MWSKJUFEEkFpEamMeMiYide2eXi22WynPCWkPGia1HfEi2iHpcd9ZRR0QRVyM1EzYnQnJ1FjNHIRERERERERERERERERERER"],["Eastgate",88,"J3QREREhERERIREQHSI1FFPTRTNS0yMQHoOLbYPTyki11MpQHjPKZtLC2yyl09ZAGIRmRnF1uoZkZVcgERERERESmVEREREQ"],["Fairmont",94,"J3MRNhERERERERERLRJjNiMkQzFVFEG3LoWMWpp9isaaXYemLRecSoYcWMeJXGiVFBN2NEIWNFFmFjM3ERERERERERERERER"],["Goldhaven",108,"FHQRElEWJyERERERERFMOBVBwVw6cyUkIzMTQYg3eLTFrDp8aZxmy12YWzyHpMaLOkyZpsTGPGkWhRdhdHgmJkdhUWcWNBERERERERERERERERER"],["Goldleaf",92,"E3UREWEVNSERERKCLTkUUdFLaVFBJiqkWihqlcS6aFuaeolhPS1phsWpaFx2qZhRFYYWcWR4M2NzVlUhERERERERERERERER"],["Grandview",112,"FHURERERERYREXEREREQTCgjMmE0MW1DM3FCQyMgeChsh6eox4xLgtasedkQTC1JG5iV13wrgdenLqoQFXUjFWVSYXcUMWF1FSQQEREREREREREREREREREQ"],["Harborview",122,"JhYRERGBERERERFEEREREC0dFSIy1iFTEzQkRCQkIUAujli3uNapbGyIeIe5nHmQLR15xoHUukxZEuRnx2fMUBUVN2MxdzJ1IxFhMzcyRRAREREREREREREREREREREQ"],["Ironwood",99,"JxERERERERERERERYi0TQWQkQ0IjNhJjFcMtPYl8a7XKh8aaXGmzLSsZa2qUuePFm0xpsyckEnUlQkJRRyJ0F3IRERERERERERERERER"],["Lakeshore",107,"NhERJxERERNhEREREREsEUQcMiMUVMUTUTMTMSwRnD2jyl2Eymx4yXy0LBLMPcTWRtW4fFmyTGMYhHY1NVcmcmUlclEWcRERERERERERERERERER"],["Museum",85,"NxRRERERERERERFPS6M0JUFCM1FEMku8p4xsaJyH09qLR+emnEfKlnjTyGwjQlJ2N1J0J2JkNRERERERERERERER"],["Oakridge",95,"FHMRE3EREmEWEREREDw9JTK0IzJhbRVSMxB5G2jSyi2WuH1K1bwgTC1q09wcE7ldPaa2IBVzJ2JERRJSd0rFdhARERERERERERFJkxEQ"],["Pinecrest",101,"N3JiERERERERERERITxqYkQhQRQyMiQUU9Q+prTXmpt4qLfJjHPTPBGkxKt2hzdx1lXE0hQRUmJDcydTIUclcVURERERERERERERERER"],["Redstone",96,"N3IRESYRESERERERECx4JBJsJTqCYyRBMxAu1cmLbIpZemxrxMtALIfWW0w5mGtMaabWMCQmRyN2NzNzdDVSZxAREREREREREREREREQ"],["Rosewood",103,"N3ERERERERERERERFTA7hzYjYiQkIkNiFkFaYD3UxbqEyn2IjFuHxblgO5bEtLfWSa49TIa2uGAkJkc0ckcjNRRzF1FnMBEREREREREREREREREQ"],["Silvercrest",115,"FnKCYREREREREREREREhWmNy0zMkEjIkEzEyFUeiG7Ph1YiZuafGfZe8a2ahM6bh0da4Z2HSLBa2R8WRF3Fhc1I4RCFXJRF2J1JyERERERERERERERERERER"],["Sterling",83,"FnEhERETREERERFaZOMkEzWUQ0IVURuz09ptl5iKjHjRM6bS5kwVl4ldbYEXcWVXJRF0NSZ50xEREREREREREVii"],["Stonehaven",118,"FmIhERERERRRERERERERS2TTJRIyEyWkFEMjJBIyG7PTxqqMasarSNd4uZqNM5bS07ldinaaa9PVx1ldF3JlSDU2F1NVN3JhODU2ERERERERERERERERERER"],["Summit",79,"FWIRERERERE0EhA7ZEIyMjEzMjVqIBuz14qdttqceGoQI5fXiWyV2FxYWRAXgndFNlN0NjQoIBEREREREREREREQ"],["Suncrest",93,"FnEREREREREREREhWmNDM0IUIjIkFFPUG7PIfHt4qLjKfXPTM6bJa0uWJ3HmVcTRF3F2NiUnVCFXJXFlERERERERERERERER"],["Westbrook",114,"RhJDERERI2EREREREXEQLUuTMhU3pMUTMVQTUbQwHL3FvGtno8lumItMeLpAGLi2tzi2g7hsGGtbabxQE0NRdidSc4cVEXYVclJgEREREREREREREREREREQ"],["Westhaven",111,"JxM1ERERIYEREREREREQHT11MxVUwtYjUkMkIkQQGb3Ey210wteIt8h6xbtAFebkxkbTsdWMpql6dJlQEVFhZxZhc3NGZDQXUlUgEREREREREREREREREREQ"],["Whitestone",120,"NhNEghVBIREREREREREREB49hLc1SYFCJTpyYyQxMxAavcK2uXl4nIlaemx6xctAFtfRtLh4aoY5mVtNaKbGMBJSYWJkM3N0NzRzdDRSZxAREREREREREREREREREREQ"]].map(([text,width,data])=>{
  const cols=Math.ceil((width+2)/4),raw=atob(data),ink=new Float32Array(cols*6);
  for(let i=0;i<ink.length;i++){
    const x=i%cols,y=(i-x)/cols,a=raw.charCodeAt(y*Math.ceil(cols/2)+(x>>1));
    ink[i]=((x&1)?a&15:a>>4)/15;
  }
  return {text,width,cols,ink};
});
function readSmallTitle(gray,left){
 const stride=296,sum=new Float32Array(stride*6);
 for(let y=0;y<24;y++)for(let x=1;x<stride;x++)
   sum[(y>>2)*stride+x]+=Math.max(0,Math.min(1,(gray(left+x-1,260+y)-45)/191))/16;
 let end=0;
 for(let x=1;x<stride;x++){
   let a=0;
   for(let y=0;y<6;y++){const k=y*stride+x;a+=sum[k];sum[k]+=sum[k-1];}
   if(a>.122)end=x;
 }
 if(end<105||end>284)return null;
 const error=(t,x)=>{
   let best=Infinity;
   for(let offset=x-2;offset<=x+2;offset++){
     let cost=0;
     for(let i=0,y=0;y<6;y++)for(let j=0,k=y*stride+offset-2;j<t.cols;j++,k+=4)
       cost+=(sum[k+4]-sum[k]-t.ink[i++])**2;
     best=Math.min(best,cost/t.ink.length);
   }
   return best;
 };
 const [type,alt]=labels.filter(t=>t.text==='Bank'||t.text==='Museum').map(t=>{
   const x=end-t.width;
   return {...t,x,err:error(t,x)};
 }).sort((a,b)=>a.err-b.err);
 if(type.err>.039||alt.err-type.err<.006)return null;
 const [a,b]=labels.filter(t=>t.text!=='Bank'&&t.text!=='Museum').map(t=>{
   const d=Math.abs(6+t.width+7-type.x);
   return {...t,d,err:error(t,6)+.001*Math.max(0,d-1)**2};
 }).sort((a,b)=>a.err-b.err);
 // Compare the stem to its suffix as a reference for compression.
 // Only use a known name on a clear match. Otherwise read glyphs as usual.
 const strong=a.d<=3&&a.err<.027&&a.err<type.err+.009&&b.err-a.err>.0035;
 return {stem:strong?a.text:null,type:type.text,confidence:Math.max(0,1.06-14*a.err)};
}

function readTitle(gray,left) {
  const label=readSmallTitle(gray,left);
  if(label?.stem)return {name:label.stem+' '+label.type,type:label.type,nameConfidence:Math.min(1,label.confidence)};
  // Keep the other cards usable when only the building type can be read.
  const unknown=()=>({name:'? '+label.type,type:label.type,nameConfidence:0});

  const n=296,p=new Float32Array(n),ink=new Float32Array(n*12),energy=new Float32Array(n);
  let first=n,last=0;
  for(let x=0;x<n;x++){
    for(let y=0;y<24;y++){
      // Offset the blur from reducing and re-expanding a small screenshot.
      const a=left+x,b=260+y,center=gray(a,b);
      const blur=.25*(gray(a-1,b)+gray(a+1,b)+gray(a,b-1)+gray(a,b+1));
      const value=Math.max(0,Math.min(1,(center+.65*(center-blur)-53)/184));
      p[x]=Math.max(p[x],value); energy[x]+=value;
      ink[x*12+(y>>1)]+=value*.5;
    }
    if(p[x]>.46){first=Math.min(first,x);last=x+1}
  }
  if(last-first<68){
    if(label)return unknown();
    throw Error('Use the full three-building selection image.');
  }
  // The final word has sharply different fixed widths (Bank or Museum).
  const gaps=[];
  for(let x=first;x<last;x++){
    if(p[x]>.53)continue;
    const a=x;
    while(x<last&&p[x]<=.53)x++;
    if(x-a>=3)gaps.push([a,x]);
  }
  let split=null,score=Infinity,type='Bank';
  for(const [a,b] of gaps)for(const [key,width] of [['Museum',84],['Bank',51]]){
    let z=Math.abs(last-b-width)+.42*Math.abs(b-a-7)+1.4*Math.max(0,5-(b-a));
    if(z<score){score=z;split=[a,b];type=key}
  }
  if(!split||score>9||label&&type!==label.type){
    if(label)return unknown();
    throw Error('Use a complete building selection with all three names visible.');
  }
  let lo=first,words=[],worst=0,total=0;
  for(const [a,b] of gaps){
    if(a>split[0])break;
    if(a!==split[0]&&b-a<6)continue;
    if(a-lo>=3){
      const out=matchNameWord(ink,energy,lo,a);
      words.push(out.word); worst=Math.max(worst,out.max); total+=out.cost;
    }
    lo=b;
  }
  let nameConfidence=Math.max(0,Math.min(1,1.07-2.9*worst-2.2*total/Math.max(5,split[0]-first)-.012*score));
  if(!words.length||words.includes('?'))nameConfidence=0;
  return {name:(words.join(' ')||'?')+' '+type,type,nameConfidence};
}

// All three cards share a vertical origin. Read it from the color and
// spacing of the four meters, independent of the number of badge rows.
function meterShift(rgba,h){
  const score=new Float32Array(h),blue=new Float32Array(h);
  for(let y=246;y<Math.min(h,460);y++){
    for(let x=31;x<991;x+=4){
      const p=(y*1024+x)*4,r=rgba[p],g=rgba[p+1],b=rgba[p+2];
      if(r+g+b<276||Math.max(r,g,b)-Math.min(r,g,b)<23)continue;
      score[y]++;
      if(b-r>31&&b-g>12)blue[y]++;
    }
  }
  const centers=[315,347.86,380.57,413.25];
  let best=0,rough=0;
  for(let d=-51;d<=32;d++){
    let total=0;
    for(const c of centers){
      const y=Math.round(c)+d;
      for(let k=y-3;k<=y+3;k++)total+=(score[k]||0)+(c===centers[2]?blue[k]||0:0);
    }
    if(total>best){best=total;rough=d}
  }
  if(best<64)throw Error('Use the full three-building selection image.');
  let weighted=0,num=0;
  for(const c of centers){
    const y=Math.round(c)+rough;
    for(let k=y-5;k<=y+5;k++){
      const z=score[k]||0;
      weighted+=(k-c)*z;num+=z;
    }
  }
  return weighted/num;
}
hmCardShift=function(canvas){
  const h=canvas.height;
  if(canvas.width!==1024||h<395)throw Error('Use the full three-building selection image.');
  return Math.round(meterShift(canvas.getContext('2d').getImageData(0,0,1024,h).data,h))||0;
};
hmReadCards=function(canvas){
  const w=canvas.width,h=canvas.height;
  if(w!==1024||h<395)throw Error('Use the full three-building selection image.');
  const rgba=canvas.getContext('2d').getImageData(0,0,w,h).data;
  const delta=Math.round(meterShift(rgba,h));
  function gray(x,y){let j=4*((y+delta)*w+x);return (rgba[j]+rgba[j+1]+rgba[j+2])/3}
  return [30,371,713].map(x=>{
    function track(y,maximum){
      let fill=0;
      for(let i=0;i<281;i++){
        const light=(gray(x+i,y-1)+gray(x+i,y)+gray(x+i,y+1))/3;
        if(light>92)fill++;
      }
      return Math.round(maximum*fill/281);
    }
    // Read the fill directly. The two metrics use different thresholds.
    // Channel medians ignore anti-aliased caps, WebP noise and dark rails.
    function trackColor(y){
      const channels=[[],[],[]];
      for(let v=y-1;v<=y+1;v++)for(let u=x+2;u<x+279;u++){
        if(gray(u,v)<105)continue;
        const k=4*((v+delta)*w+u);
        for(let j=0;j<3;j++)channels[j].push(rgba[k+j]);
      }
      if(!channels[0].length)return '#76b8a4';
      return '#'+channels.map(a=>a.sort((p,q)=>p-q)[a.length>>1].toString(16).padStart(2,'0')).join('');
    }
    // Both condition badges use the same text color. The Concrete icon is
    // pale cyan; the Blackout icon is dark. Check text presence separately.
    let blackout=false,concrete=false;
    for(const y of [439,468]){
      if(y+delta+8>=h)continue;
      let text=0,icon=0;
      for(let v=y-7;v<=y+7;v++){
        for(let u=x+28;u<x+187;u++) if(gray(u,v)>119)text++;
        for(let u=x+9;u<x+21;u++) icon+=gray(u,v);
      }
      if(text>145) {
        if(icon/(15*12)>119)concrete=true;
        else blackout=true;
      }
    }
    const difficulty=track(414,5);
    if(!difficulty)throw Error('Use the full three-building selection image.');
    return {...readTitle(gray,x-6),guards:track(315,30),wealth:track(348,100),
      time:track(381,15),difficulty,blackout,concrete,
      securityColor:trackColor(315),difficultyColor:trackColor(414)};
  });
};
})();


// The two outside corners show the full facade, even for museums with
// tall undivided windows. The roof and ground recede at 2.91 / 6.325.
function hmProject(i,floors,tallest,scale=1){
  // The whole row of buildings has one baseline. Its vertical position
  // depends on the tallest facade, independently of the modifier rows.
  const a=6.325*scale,b=2.91*scale,pitch=19.65;
  return {floors,scale,a,b,x0:151.7+i*1024/3+3*(6.325-a),
    y0:20.85+pitch*(tallest-floors)+(2.91*42+pitch*floors)*(1-scale)};
}
hmFloors=function(canvas,i,type,tallest=4) {
  const cx=(i+.5)*1024/3, left=Math.round(cx)-153, w=306, h=Math.round(235+19.65*(tallest-4));
  const px=canvas.getContext('2d').getImageData(left,0,w,h).data;
  const top=new Int16Array(w).fill(h), bottom=new Int16Array(w).fill(-1), count=new Uint16Array(w);
  for(let y=0,k=0;y<h;y++) for(let x=0;x<w;x++,k+=4){
    if(px[k+3]>90 && Math.max(px[k],px[k+1],px[k+2])>92 && px[k]+px[k+1]+px[k+2]>208){
      if(y<top[x]) top[x]=y;
      bottom[x]=y; count[x]++;
    }
  }
  const median=a=>{a=a.slice().sort((a,b)=>a-b);const n=a.length;return n?(a[(n-1)>>1]+a[n>>1])/2:0;};
  const side=dir=>{
    let x=dir===1?0:w-1;
    for(;x>=0&&x<w;x+=dir) if(count[x]>=12 && count[x+dir]>=18 && count[x+2*dir]>=22) break;
    if(x<0||x>=w) return null;
    const measurements=[];
    for(let d=1;d<=5;d++){
      const u=x+d*dir;
      // Remove the roof strokes plus the two diagonal edges inside this column.
      measurements.push(bottom[u]-top[u]+1 - 2 - 2*d*2.91/6.325);
    }
    const height=median(measurements);
    return {x:x+left+.5,height,spread:median(measurements.map(n=>Math.abs(n-height)))};
  };
  const sides=[side(1),side(-1)].filter(s=>s && s.height>26 && s.height<114);
  const pitch=19.65, candidates=[];
  for(let f=2;f<=tallest;f++){
    // Tall previews may need to shrink uniformly to fit the thumbnail.
    const scales=f===5?[1,201.5/(2.91*42+pitch*f)]:[1];
    for(let s of scales){
      const errors=sides.map(t=>Math.abs(t.height-pitch*f*s)+Math.min(8,t.spread)*.5).sort((a,b)=>a-b);
      const err=errors.length?errors[0]+.46*Math.min(10,(errors[1]??errors[0])-errors[0]):100;
      candidates.push({floors:f,scale:s,err});
    }
  }
  candidates.sort((a,b)=>a.err-b.err);
  const {floors,scale,err}=sides.length?candidates[0]:{floors:Math.min(tallest,3),scale:1,err:100};
  const confidence=Math.max(0,Math.min(.99,.99 - Math.max(0,err-1)*.076 - (sides.length<2 ? .24 : 0)));
  const height=median(sides.map(s=>s.height))||pitch*floors;
  return {...hmProject(i,floors,tallest,scale),confidence,height};
};

/* Infer the footprint on the game's 24 by 18 grid. Cut the grid along
   bright roof trim, so roof fixtures usually stay part of a single roof. */
(()=>{
const W=24,H=18,N=432, dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const unit=x=>Math.min(1,Math.max(0,x));
function segment(weights,edges){
 const n=N+2,source=N,sink=N+1,g=Array.from({length:n},()=>[]);
 const link=(u,v,c,r=0)=>{
   const a={to:v,c},b={to:u,c:r};a.back=b;b.back=a;g[u].push(a);g[v].push(b);
 };
 weights.forEach((w,k)=>w>0?link(source,k,w):link(k,sink,-w));
 edges.forEach(([i,j,c])=>link(i,j,c,c));
 const level=new Int16Array(n),ptr=new Int16Array(n);
 function send(v,f){
   if(v===sink)return f;
   for(;ptr[v]<g[v].length;ptr[v]++){
     let e=g[v][ptr[v]];
     if(e.c<=1e-7||level[e.to]!==level[v]+1)continue;
     const a=send(e.to,Math.min(e.c,f));
     if(a>1e-7){e.c-=a;e.back.c+=a;return a;}
   }
   return 0;
 }
 for(;;){
   level.fill(-1);level[source]=0;const queue=[source];
   for(const v of queue) for(const e of g[v])if(e.c>1e-7&&level[e.to]<0){level[e.to]=level[v]+1;queue.push(e.to);}
   if(level[sink]<0)break;
   ptr.fill(0);while(send(source,1e6)>1e-7){}
 }
 return Uint8Array.from(weights,(_,k)=>+(level[k]>=0));
}
function regions(mask,val){
 const seen=new Set(),out=[];
 for(let k=0;k<N;k++)if(mask[k]===val&&!seen.has(k)){
   const queue=[k];seen.add(k);
   for(const j of queue)for(const t of [j-W,j+W,j%W?j-1:-1,j%W!==W-1?j+1:-1])
     if(mask[t]===val&&!seen.has(t)){queue.push(t);seen.add(t);}
   out.push(queue);
 }
 return out;
}
function museumCut(mask,vote,V){
 // Trace a two-tile passage. Evidence from the neighboring rows carries
 // the cut past roof vents and recesses along the outside of the building.
 const options=Array.from({length:9},(_,i)=>7+i);
 let paths=options.map(x=>({x,cost:0,path:[]}));
 for(let y=0;y<H;y++)paths=options.map(x=>{
   const k=y*W+x,roof=q=>unit(vote[q]/4);
   const unary=4.5*(roof(k)+roof(k+1))-1.6*(V[y][x]+V[y][x+2])-
     .9*(mask[k-1]+mask[k+2])+.5*(mask[k]+mask[k+1])+.04*Math.abs(x-11);
   let best=null,score=Infinity;
   for(const item of paths){
     const d=Math.abs(item.x-x);
     // Museum wings usually shift at the two band boundaries. Keep
     // other turns possible when the observed trim supports them.
     const t=item.cost+(d?1.65+1.9*d+((y===6||y===13)?0:3.2):0);
     if(d<=1&&t<score){best=item;score=t;}
   }
   return {x,cost:score+unary,path:best.path.concat(x)};
 });
 return paths.sort((a,b)=>a.cost-b.cost)[0].path;
}
hmOutline=function(canvas,i,type,proj){
 const {x0,y0,a,b}=proj,pix=canvas.getContext('2d').getImageData(0,0,1024,236).data;
 // Restore contrast lost on shrunken bank thumbnails. Limit the
 // filter to this roof region, leaving the original image unchanged.
 if(proj.sharpen){
   const src=pix.slice(),stride=1024*4;
   const left=Math.floor(i*1024/3)+26;
   for(let y=1;y<220;y++)for(let x=left;x<left+290;x++){
     const p=y*stride+4*x;
     for(let j=p;j<p+3;j++)pix[j]=2*src[j]-.25*(src[j-4]+src[j+4]+src[j-stride]+src[j+stride]);
   }
 }
 const sample=(u,v)=>{
   const xx=x0+a*(u-v)-.5,yy=Math.max(0,y0+b*(u+v)-.5),x=Math.floor(xx),y=Math.floor(yy),
      fx=xx-x,fy=yy-y,k=(y*1024+x)*4;
   const out=[];
   for(let c=k;c<k+3;c++)out.push((1-fy)*((1-fx)*pix[c]+fx*pix[c+4])+fy*((1-fx)*pix[c+4096]+fx*pix[c+4100]));
   return out;
 };
 const centers=Array.from({length:N},(_,k)=>sample(k%W+.5,Math.floor(k/W)+.5));
 const buckets=new Map();
 for(const p of centers)if(p[1]>105){
   const key=p.map(c=>Math.round(c/8)).join();
   const group=buckets.get(key)||[];group.push(p);buckets.set(key,group);
 }
 const group=[...buckets.values()].sort((l,r)=>r.length-l.length)[0]||[[160,160,160]];
 const roof=[0,1,2].map(c=>group.reduce((s,p)=>s+p[c],0)/group.length);
 const palettes=[[[215,208,194],[238,231,216]],[[191,203,214],[220,230,237]],[[184,181,180],[215,201,184]],[[141,158,153],[255,240,205]]];
 const [surface,border]=palettes[3];
 const nearest=palettes.sort((l,r)=>dist(l[0],roof)-dist(r[0],roof))[0];
 const museum=type==='Museum',trim=dist(nearest[0],roof)<17?nearest[1]:roof.map(c=>Math.min(255,c+25));
 const range=dist(roof,trim);
 const rim=(x,y,dx,dy)=>{
   let e=0;
   for(const f of [.2,.35,.5,.65,.8])e+=Math.min(1.2,dist(sample(x+dx*f,y+dy*f),trim)/range);
   return unit(((proj.faint ? .82 : .76)-e/5)/.47);
 };
 const V=Array.from({length:H},(_,y)=>Array.from({length:W+1},(_,x)=>rim(x,y,0,1)));
 const B=Array.from({length:H+1},(_,y)=>Array.from({length:W},(_,x)=>rim(x,y,1,0)));
 const vote=centers.map((p,k)=>{
   const x=k%W+.5,y=Math.floor(k/W)+.5;
   const r=dist(p,roof),d=dist(p,[32,36,44]);
   const ts=[[-.17,0],[.17,0],[0,-.17],[0,.17]].map(([dx,dy])=>sample(x+dx,y+dy));
   const t=ts.reduce((s,p)=>s+Math.min(50,dist(p,roof)),0)/4;
   if(d<14 && ts.filter(p=>dist(p,[32,36,44])<23).length>=2)return -10;
   if(r<7&&t<9)return 6;
   if(r<11&&t<15)return 3;
   if(!museum){
     if(proj.faint&&r<18&&t<16)return 2;
     // On shrunken images a roof edge bleeds into the dark background.
     if(d<79&&ts.some(q=>dist(q,[32,36,44])<59))return -9;
     // Both edges tint the center of a one-tile-wide wing.
     const u=k%W,v=Math.floor(k/W);
     if(r<(proj.faint?32:22)&&t<(proj.faint?34:25)&&Math.max(V[v][u]+V[v][u+1],B[v][u]+B[v+1][u])>1.2)return 2;
   }
   if(museum){
     // When pale trim blurs into a museum roof along a dark edge,
     // its green center is still much brighter than the background.
     if(r<60&&p[1]>roof[1]&&p[2]>roof[2]&&
        ((k%W&&dist(centers[k-1],[32,36,44])<50)||(k>=W&&dist(centers[k-W],[32,36,44])<50)))return 1.55;
     // Two parallel rim lines joined to an existing roof can mark the
     // last cell of a thin wing even when trim dominates its color.
     const u=k%W,v=Math.floor(k/W);
     if(r<70&&p[2]>roof[2]&&(
       (v&&V[v][u]+V[v][u+1]>1.55&&B[v][u]<.42&&dist(centers[k-W],roof)<40)||
       (u&&B[v][u]+B[v+1][u]>1.55&&V[v][u]<.42&&dist(centers[k-1],roof)<40)))return .8;
     if(p[2]<roof[2]-5&&p[1]-p[2]>10)return -.35;
     // After downsampling, a narrow band of pale fascia can blend
     // almost exactly into the green roof. Test that color mixture
     // against all three channels before assigning it to the roof.
     const mix=(p[0]-surface[0])/(border[0]-surface[0]);
     const residual=c=>Math.abs(p[c]-surface[c]-mix*(border[c]-surface[c]));
     if(mix>=.075&&mix<.53&&residual(1)<2&&residual(2)<2&&r<54)return -.25;
     if(r<23&&t<26)return 1.55;
   }
   // Window trim just below a roof can look green at the centre of
   // a cell. Let neighboring roof surfaces decide these weak samples.
   if(museum&&r<49&&t<48&&p[0]>=roof[0]-6&&p[1]>=roof[1]-6&&p[2]>=roof[2]-6)return -.25;
   if(p[0]<148&&p[2]-p[0]>12&&p[2]-p[0]<40&&p[1]>75&&p[2]<162)return -.35;
   return museum?-1.7:proj.faint?-1.3:-1.75;
 });
 const links=[],weights=vote.slice();
 for(let k=0;k<N;k++){
   const x=k%W,y=Math.floor(k/W);
   for(const [j,str] of [[x?k-1:-1,V[y][x]],[y?k-W:-1,B[y][x]],[x<W-1?k+1:-1,V[y][x+1]],[y<H-1?k+W:-1,B[y+1][x]]]){
     if(j<0){if(str>.8&&(!museum||vote[k]>0))weights[k]+=.95;continue;}
     if(k<j)links.push([k,j,.055+3.35*(1-str)**1.5]);
     if(museum){
       // Cream borders have more contrast than bank roof outlines.
       // Penalize facade-colored samples on the far side of that edge.
       if(str>.5&&vote[k]<0&&(vote[j]>1||(vote[j]>-.5&&vote[k]<-1)))weights[k]-=3.25;
     }else if(str>.87&&vote[k]<0&&vote[j]>1)weights[k]-=1.15;
   }
 }
 let upper=segment(weights,links);
 const around=k=>{const x=k%W,y=k/W|0;return [[x?k-1:-1,V[y][x]],[x<W-1?k+1:-1,V[y][x+1]],[k-W,B[y][x]],[k+W,B[y+1][x]]];};
 for(const part of regions(upper,0)){
   if(part.some(k=>k%W===0||k%W===23||k<24||k>=408)){
     // A tiny solid patch of rim colour is the top of a rooftop box.
     if(!museum&&part.length<5&&part.every(k=>dist(centers[k],trim)<13))part.forEach(k=>upper[k]=1);
     continue;
   }
   // Pale rooftop boxes can touch a courtyard in projection. Remove
   // short, bright spurs of the interior void, retaining its main walls.
   if(!museum&&part.length>8){
     for(const key of [k=>k%W,k=>Math.floor(k/W)]){
       const axes=part.map(key),lo=Math.min(...axes),hi=Math.max(...axes);
       for(const dir of [1,-1]){
         const start=dir>0?lo:hi;
         for(let j=1;j<=3;j++){
           const spur=part.filter(k=>dir*(key(k)-start)<j);
           if(spur.length>8||spur.length*2>=part.length)break;
           const colors=spur.map(k=>dist(centers[k],trim));
           if(Math.max(...colors)>40||colors.filter(c=>c<14).length<3)continue;
           const width=part.filter(k=>key(k)===start+dir*j).length;
           if(width>=2*spur.length/j)spur.forEach(k=>upper[k]=1);
         }
       }
     }
   }
   const border=part.flatMap(k=>around(k).filter(([j])=>upper[j]));
   const minRim=proj.faint&&part.length>=12 ? .18 : .54;
   if((part.length<6&&part.every(k=>dist(centers[k],trim)<15))||
      border.reduce((sum,e)=>sum+e[1],0)<minRim*border.length)part.forEach(k=>upper[k]=1);
 }
 for(const part of regions(upper,1))if(part.length<5)part.forEach(k=>upper[k]=0);
 // Vents sometimes project over a missing edge. Remove only isolated
 // short runs of non-roof pixels with no trim along their exposed side.
 if(museum)for(const vertical of [false,true]){
   const length=vertical?H:W,lines=vertical?W:H;
   const key=(r,t)=>vertical?t*W+r:r*W+t;
   for(let r=0;r<lines;r++)for(let start=0;start<length;){
     if(!upper[key(r,start)]){start++;continue;}
     const cells=[];
     do{cells.push(key(r,start++));}while(start<length&&upper[key(r,start)]);
     if(cells.length>4||cells.some(k=>vote[k]>0))continue;
     for(const side of [-1,1]){
       const index=(vertical?0:2)+(side>0?1:0);
       const outside=cells.map(k=>around(k)[index]);
       if(outside.every(([j,v])=>!upper[j]&&v<.25)){
         for(const k of cells)upper[k]=0;
         break;
       }
     }
   }
 }
 const seam=museum?museumCut(upper,vote,V):[];
 const base=upper.slice();
 if(museum)seam.forEach((x,y)=>{
   const k=y*W+x;
   // On the ground floor the corridor joins the wings. When a corner
   // recess removes a whole wing in one row, the corridor can end flush
   // with that corner. Never bridge across a courtyard or a wider notch.
   const left=upper[k-1],right=upper[k+2];
   if((left&&right)||(left&&!upper.subarray(k+2,(y+1)*W).some(Boolean))||
      (right&&!upper.subarray(y*W,k).some(Boolean)))base[k]=base[k+1]=1;
   upper[k]=upper[k+1]=0;
 });
 let edges=0,match=0;
 upper.forEach((v,k)=>{if(v)for(const [j,t] of around(k))if(!upper[j]){edges++;match+=t;}});
 const fit=edges?match/edges:0;
 // Small WebP previews can lose most bank trim, especially around
 // a courtyard. Retry once using weaker evidence for broad openings.
 if(!museum&&proj.sharpen&&!proj.faint&&fit<.56)
   return hmOutline(canvas,i,type,{...proj,faint:true});
 // For blurry roofs keep a separate check against the photograph. A
 // complete floor can resolve uncertain cells if the clearly visible
 // roof and background samples agree and its edges follow the trim.
 function supports(view){
   const roofMask=view.slice();
   seam.forEach((x,y)=>{roofMask[y*W+x]=roofMask[y*W+x+1]=0;});
   let strong=0,conflicts=0,n=0,shared=0,support=0;
   for(let k=0;k<N;k++){
     const v=roofMask[k];
     if(vote[k]>=3||vote[k]<=-9){
       strong++;
       if(v!==+(vote[k]>0))conflicts++;
     }
     if(v)for(const [j,t] of around(k))if(!roofMask[j]){
       n++;support+=t;
       if(upper[k]&&!upper[j])shared++;
     }
   }
   return strong>=N/4&&conflicts<=Math.max(5,strong*.017)&&n>0&&shared>=.66*n&&support>=.8*fit*n;
 }
 return {base,upper,seam,fit,supports};
};
})();

// ── picture → three buildings ──
export const GRID_W = 24, GRID_H = 18; // tiles; a map screenshot is this plus a one-tile border (26 × 20)

const newCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tiles = mask => mask.reduce((s, v) => s + v, 0);

/** Could this be the building picture? Only the shape is checked here; the cards are checked by reading them. */
export function hasSelectionShape(w, h) {
  const height = 1024 * h / w;
  return height >= 395 && height <= 540;
}

// The picture at 1024 px wide, and how tall its tallest building is (from where the meters sit).
function normalizeSelection(image, width, height, makeCanvas) {
  const h = 1024 * height / width;
  const c = makeCanvas(1024, Math.round(h));
  const draw = () => c.getContext('2d', { willReadFrequently: true }).drawImage(image, 0, 0, 1024, c.height);
  draw();
  const shift = hmCardShift(c), tallest = Math.max(2, Math.min(5, 4 + Math.round(shift / 19.65)));
  if (Math.abs(shift - (tallest - 4) * 19.65) > 5) throw new Error('The picture is cut off.');
  // A small preview can lose a pixel of height: put its real shape back before the thin roof lines are read.
  if (width !== 1024) {
    const heights = [[408, 437, 465], [429, 456, 485], [447, 476, 505], [467, 496, 524]][tallest - 2];
    const nearest = heights.reduce((a, b) => Math.abs(h - a) < Math.abs(h - b) ? a : b);
    if (nearest !== c.height && Math.abs(nearest - h) <= Math.min(3, 1024 / width)) { c.height = nearest; draw(); }
  }
  return { preview: c, tallest, reduced: width < 1000 };
}

function traceBuilding({ preview, tallest, reduced }, i, type) {
  const dim = hmFloors(preview, i, type, tallest);
  let winner = null;
  const trial = proj => {
    const shape = hmOutline(preview, i, type, { ...proj, sharpen: reduced && type === 'Bank' });
    if (tiles(shape.base) < 80) return;
    const penalty = dim.confidence > .87 ? .16 : .06; // a clear facade height outweighs weak roof trim
    const score = shape.fit - penalty * Math.abs(proj.floors - dim.floors);
    if (!winner || score > winner.score + .015) winner = { score, ...dim, ...proj, ...shape };
  };
  trial(dim);
  // A short face can hide behind a wing: try the other heights when the two measurements disagree.
  if (!winner || winner.fit < .56 || dim.confidence < .6) {
    for (let floors = 2; floors <= tallest; floors++) {
      if (floors !== dim.floors || dim.scale !== 1) trial(hmProject(i, floors, tallest));
    }
  }
  if (dim.floors === 5) trial(hmProject(i, 5, tallest, dim.scale === 1 ? 201.5 / (2.91 * 42 + 19.65 * 5) : 1));
  if (!winner || winner.fit < .16) throw new Error('The roof edges are unclear.');
  return winner;
}

/**
 * The three buildings in the picture, or null when it is not the building picture.
 * Throws when it is that picture but a roof can't be traced.
 * Each: { name, type, floors, blackout, concrete, guards, wealth, minutes, difficulty, lives, unsure, outlines, … } — outlines[floor] is a 24 × 18 mask.
 * In a museum the wings only join on floor 1, so the floors above have their own outline.
 */
export function readSelection(image, width, height, makeCanvas = newCanvas) {
  if (!hasSelectionShape(width, height)) return null;
  let setup, cards;
  try {
    setup = normalizeSelection(image, width, height, makeCanvas);
    cards = hmReadCards(setup.preview);
  } catch (_) { return null; }
  return cards.map((card, i) => {
    const shape = traceBuilding(setup, i, card.type);
    return {
      name: card.name, type: card.type, floors: shape.floors, blackout: card.blackout, concrete: card.concrete,
      // the card's four bars: guards out of 30, wealth in %, minutes out of 15, difficulty 1–5 (5 = one life, 5× reward)
      guards: card.guards, wealth: card.wealth, minutes: card.time, difficulty: card.difficulty, lives: 6 - card.difficulty,
      securityColor: card.securityColor, difficultyColor: card.difficultyColor,
      fit: shape.fit, supports: shape.supports, // for telling floors apart (mapFloors.js)
      unsure: width < 600 || card.nameConfidence < .68 || shape.fit < .69 || (shape.confidence < .7 && shape.fit < .88),
      outlines: Array.from({ length: shape.floors }, (_, floor) => floor ? shape.upper : shape.base)
    };
  });
}

/** Draws an outline on a w × h canvas, on the same tiles as a map screenshot of that size. */
export function drawOutline(ctx, mask, w, h) {
  const sx = w / (GRID_W + 2), sy = h / (GRID_H + 2);
  const at = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H && mask[y * GRID_W + x];
  const X = x => Math.round((x + 1) * sx), Y = y => Math.round((y + 1) * sy);
  ctx.save();
  ctx.fillStyle = '#0b1927'; // darker than the game's visited floor (#122234), so visited rooms still stand out
  ctx.strokeStyle = '#607e98';
  ctx.lineWidth = Math.max(2, sx / 6);
  ctx.lineCap = 'square';
  ctx.beginPath();
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    if (!at(x, y)) continue;
    ctx.fillRect(X(x), Y(y), X(x + 1) - X(x), Y(y + 1) - Y(y));
    if (!at(x - 1, y)) { ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x), Y(y + 1)); }
    if (!at(x + 1, y)) { ctx.moveTo(X(x + 1), Y(y)); ctx.lineTo(X(x + 1), Y(y + 1)); }
    if (!at(x, y - 1)) { ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x + 1), Y(y)); }
    if (!at(x, y + 1)) { ctx.moveTo(X(x), Y(y + 1)); ctx.lineTo(X(x + 1), Y(y + 1)); }
  }
  ctx.stroke();
  ctx.restore();
}
